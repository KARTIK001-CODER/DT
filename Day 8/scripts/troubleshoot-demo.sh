#!/usr/bin/env bash
set -u

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$APP_DIR"

rm -f logs/*.log

echo "=== 1. Start conflicting legacy GTFS worker on port 18080 ==="
node scripts/stale-gtfs-feed.js &
STALE_PID=$!
sleep 1

echo ""
echo "=== 2. Attempt to start transit-companion on port 18080 (expected EADDRINUSE) ==="
node src/server.js || echo "transit-companion exited with code $?"

echo ""
echo "=== 3. [Processes] ps -ef | grep -E 'PID|node' ==="
ps -ef | grep -E 'PID|node'

echo ""
echo "=== 4. [Disk] df -h . && du -sh logs/ ==="
df -h .
du -sh logs/

echo ""
echo "=== 5. [Ports] netstat -ano -p TCP | grep 18080 ==="
netstat -ano -p TCP | grep 18080 || true

echo ""
echo "=== 6. [Permissions] ls -la scripts/ logs/ && chmod +x scripts/start-transit.sh ==="
ls -la scripts/ logs/
chmod +x scripts/start-transit.sh

echo ""
echo "=== 7. [Logs] tail -n 10 logs/transit-companion.log ==="
tail -n 10 logs/transit-companion.log

echo ""
echo "=== 8. Resolve conflict: stop stale worker (PID $STALE_PID) & start transit-companion ==="
kill "$STALE_PID"
wait "$STALE_PID" 2>/dev/null || true

./scripts/start-transit.sh &
APP_PID=$!
sleep 1

echo ""
echo "=== 9. Verify Public Transport Companion endpoints ==="
curl -s "http://127.0.0.1:18080/health"
echo ""
curl -s "http://127.0.0.1:18080/routes?from=Central&to=Airport" | head -n 18
echo ""
curl -s "http://127.0.0.1:18080/disruptions?severity=major" | head -n 18
echo ""

kill "$APP_PID"
wait "$APP_PID" 2>/dev/null || true
