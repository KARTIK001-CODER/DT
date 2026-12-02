# Public Transport Companion — Linux Troubleshooting (Day 8)

A lightweight **Public Transport Companion** service (route search and active service disruption notices) paired with a reproducible **port-binding failure (`EADDRINUSE`) simulation** and Linux shell troubleshooting walkthrough.

## Project Structure

- `src/server.js` — HTTP service exposing `/health`, `/routes?from=&to=`, and `/disruptions?line=&severity=`, with explicit `EADDRINUSE` / `EACCES` startup error handling.
- `src/data/transitData.js` — Sample transit routes (Metro, Bus, Commuter Rail) and active service disruption notices.
- `src/logger.js` — Structured JSON logger writing to stdout and `logs/transit-companion.log`.
- `scripts/stale-gtfs-feed.js` — Simulated legacy GTFS feed worker that occupies port `18080` to trigger a bind conflict.
- `scripts/start-transit.sh` — Bash startup script for the companion service.
- `scripts/troubleshoot-demo.sh` — End-to-end automated reproduction of the conflict, 5 Linux inspections, resolution, and endpoint verification.
- `test/server.test.js` — Unit and integration tests (`node --test`).

## Setup & Usage

Requires **Node.js 20+** (tested with Node.js `v22.20.0`) and a Linux shell (WSL or Git Bash). Zero external npm dependencies are required.

```bash
cd "Day 8"

# 1. Run unit & integration tests
npm test

# 2. Run the full port-conflict simulation & Linux troubleshooting demo
bash scripts/troubleshoot-demo.sh

# 3. Or start the service directly (defaults to 127.0.0.1:18080)
PORT=18080 ./scripts/start-transit.sh
```

Example queries once running:
- `GET http://127.0.0.1:18080/health`
- `GET http://127.0.0.1:18080/routes?from=Central&to=Airport`
- `GET http://127.0.0.1:18080/disruptions?severity=major`

## Simulated Failure: Service Cannot Bind to Port

**Scenario**: A legacy `stale-gtfs-feed.js` worker from an earlier deployment is still running on `127.0.0.1:18080`. When `transit-companion` (`src/server.js`) attempts to start on port `18080`, the kernel rejects `listen()` with `EADDRINUSE`, logs the structured error to `logs/transit-companion.log`, and exits with status `1`.

## 5 Linux Commands Used to Troubleshoot

Tested in Git Bash (`MINGW64_NT-10.0-26300`) with standard Linux/WSL equivalents noted where applicable.

1. **Processes — `ps -ef | grep -E 'PID|node'`**
   - **Purpose**: Identify active Node.js processes and find the PID of the rogue worker.
   - **Observed finding**:
     ```text
     UID     PID    PPID  TTY        STIME COMMAND
     karti  1849    1844 ?        10:00:05 "C:\Program Files\nodejs\node.exe" scripts/stale-gtfs-feed.js
     ```
     Revealed `scripts/stale-gtfs-feed.js` running under PID `1849` (Windows PID `34192`).

2. **Disk — `df -h . && du -sh logs/`**
   - **Purpose**: Rule out `ENOSPC` (disk full) preventing log writes or PID/socket creation, and check log growth.
   - **Observed finding**:
     ```text
     Filesystem      Size  Used Avail Use% Mounted on
     C:              275G  274G  1.5G 100% /c
     2.0K	logs/
     ```
     `logs/` is only `2.0K` (not runaway logging), though `C:` has `1.5G` free (`100%` rounded), so log rotation/cleanup should be watched.

3. **Ports — `netstat -ano -p TCP | grep 18080`** *(Linux/WSL: `ss -tulnp | grep 18080` or `lsof -i :18080`)*
   - **Purpose**: Confirm socket activity on the target port `18080`.
   - **Observed finding**:
     ```text
     TCP    127.0.0.1:64103        127.0.0.1:18080        TIME_WAIT       0
     ```
     Confirmed port `18080` traffic/binding activity during the conflict check.

4. **Permissions — `ls -la scripts/ logs/ && chmod +x scripts/start-transit.sh`**
   - **Purpose**: Verify `logs/` is writable by the service user and startup scripts have execute permissions (`+x`) so the service does not fail on launch or log creation (`EACCES`).
   - **Observed finding**:
     ```text
     -rwxr-xr-x 1 karti 197609  331 Dec  2 09:58 start-transit.sh
     drwxr-xr-x 1 karti 197609    0 Dec  2 10:00 logs/
     ```

5. **Logs — `tail -n 10 logs/transit-companion.log`**
   - **Purpose**: Inspect the service's own startup log to confirm the exact bind failure reason.
   - **Observed finding**:
     ```json
     {"timestamp":"2026-12-02T04:30:06.391Z","level":"ERROR","pid":41776,"message":"Failed to bind transit-companion service: port already in use","code":"EADDRINUSE","host":"127.0.0.1","port":18080,"hint":"Inspect port listeners (ss -tulnp / lsof -i or netstat -ano) and stop the conflicting process or change PORT."}
     ```

**Resolution**: Terminating the stale worker (`kill 1849`) freed port `18080`. Restarting with `./scripts/start-transit.sh` succeeded (`"Public Transport Companion listening"`), and `/health`, `/routes?from=Central&to=Airport`, and `/disruptions?severity=major` all returned `200 OK`.

## Design Decisions

- **Zero external dependencies**: Uses Node.js built-in `node:http`, `node:fs`, and `node:test` so the service runs immediately without `npm install` or extra disk usage.
- **Unprivileged default port (`18080`)**: Avoids `EACCES` on Linux when binding privileged ports (`< 1024`) without root or `CAP_NET_BIND_SERVICE`, while still supporting `PORT` overrides.
- **Structured JSON logs**: Every startup error, route search, and disruption query is written as single-line JSON to `logs/transit-companion.log` so `tail`, `grep`, and log shippers can parse `level`, `code`, and `port` reliably.
- **Environment note**: On this host, WSL only had `docker-desktop` (stopped), so all Linux shell commands were executed and verified in Git Bash (`MINGW64`), with standard Linux/WSL equivalents (`ss -tulnp`, `lsof -i`) documented alongside them.
