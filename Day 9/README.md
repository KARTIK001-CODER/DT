# Document Approval Workflow — Networking & HTTP Debugging (Day 9)

A runnable **Document Approval Workflow** (version history + role-based approval permissions) split across a frontend origin (`http://127.0.0.1:3100`) and an API origin (`http://127.0.0.1:4100`) to investigate the full browser-to-server request path and reproduce a cross-origin API failure.

## Project Structure

- `src/data/documents.js` — Seeded documents (`doc-101`, `doc-102`), version history, and role permissions (`viewer`, `editor`, `approver`, `admin`).
- `src/apiServer.js` — Approval API (`GET /api/documents`, `GET/POST /api/documents/:id/versions`, `POST /api/documents/:id/approve`, `GET /health`) with toggleable `CORS_MODE` (`fixed` | `broken`).
- `src/webServer.js` & `public/index.html` — Cross-origin Web UI with an inline **HTTP & Network Inspector** and a button to toggle broken/fixed CORS preflight.
- `src/start.js` — Starts both the Web UI (`3100`) and Approval API (`4100`).
- `scripts/repro-cors-failure.js` — Reproduces the CORS preflight failure, prints the diagnosis, applies the fix, and verifies the approval request.
- `test/workflow.test.js` — Automated `node --test` suite covering version history, `401`/`403` permissions, `409` stale-version conflicts, and CORS preflight behavior.

## Setup & Usage

Requires **Node.js 20+** (verified on `v22.20.0`), zero external dependencies.

```bash
cd "Day 9"

# Run automated tests
npm test

# Reproduce the CORS preflight failure and verify the fix
npm run repro

# Start both Web UI (http://127.0.0.1:3100) and API (http://127.0.0.1:4100)
npm start
```

---

## Request Path: Browser to Server (Document Approval Context)

When an approver clicks **Approve v3** on `http://127.0.0.1:3100` (or `https://app.docflow.internal` in production) to call `POST http://127.0.0.1:4100/api/documents/doc-101/approve` (or `https://api.docflow.internal`):

1. **DNS (Name Resolution)**
   - The browser resolves the API hostname (`api.docflow.internal` or `localhost`) via browser cache -> OS resolver/hosts file -> recursive DNS.
   - In local dev, `127.0.0.1` bypasses external DNS lookup and routes directly to the loopback interface. In production, DNS TTL controls how quickly clients pick up API IP/CDN changes.

2. **TCP & TLS (Transport & Encryption)**
   - The client opens a TCP connection to port `4100` (or `443` in production) via a 3-way handshake (`SYN` -> `SYN-ACK` -> `ACK`).
   - In production HTTPS, a **TLS 1.3 handshake** follows immediately: the server presents its certificate for `api.docflow.internal`, the browser validates the chain, and both sides derive session keys. This protects `Authorization: Bearer ...` tokens, `X-User-Role`, and confidential document payloads from interception or tampering. (Localhost demo uses plain HTTP on loopback.)

3. **CORS (Cross-Origin Resource Sharing)**
   - Even on the same host, `http://127.0.0.1:3100` and `http://127.0.0.1:4100` are **different origins** (different ports).
   - Because `POST /api/documents/doc-101/approve` sends `Content-Type: application/json` plus custom/auth headers (`Authorization`, `X-User-Role`, `X-Expected-Version`), the browser does **not** send the `POST` immediately. It first sends a **preflight `OPTIONS`** request with `Origin` and `Access-Control-Request-Headers`.
   - Only if the server responds with matching `Access-Control-Allow-Origin` and `Access-Control-Allow-Headers` does the browser transmit the actual `POST` approval.

4. **HTTP Status Codes in This Workflow**
   - `204 No Content` — Successful CORS `OPTIONS` preflight.
   - `200 OK` — Document list, version history (`GET`), or successful version approval (`POST /approve`).
   - `201 Created` — New draft version created by `editor` or `admin` (`POST /versions`).
   - `401 Unauthorized` — Missing or malformed `Authorization: Bearer <token>` header.
   - `403 Forbidden` — Authenticated user lacks permission (e.g., `viewer` or `editor` attempting to approve a document).
   - `409 Conflict` — Optimistic version lock failed: `X-Expected-Version` does not match `currentVersion` (prevents an approver from approving a stale version after an editor published a newer draft).

---

## Reproduced Network / API Failure & Diagnosis

- **Failure Scenario**: Misconfigured API CORS policy (`CORS_MODE=broken`) after adding `Authorization`, `X-User-Role`, and `X-Expected-Version` headers to the approval request.
- **Symptom**: In the browser, clicking **Approve v3** fails immediately with `TypeError: Failed to fetch` (and a DevTools Console CORS error), and **no `POST` request ever reaches `src/apiServer.js`**.
- **Root Cause**: The `OPTIONS` preflight response returned `Access-Control-Allow-Headers: Content-Type` only, omitting `Authorization`, `X-User-Role`, and `X-Expected-Version`. The browser's CORS enforcement blocked the `POST` before sending it.
- **Fix**: Update `buildCorsHeaders()` in `src/apiServer.js` to explicitly allow `Content-Type, Authorization, X-User-Role, X-Expected-Version`, return `Access-Control-Allow-Origin: http://127.0.0.1:3100` with `Vary: Origin`, and cache preflights with `Access-Control-Max-Age: 600`.

---

## Verified Test & Reproduction Output

```text
> day9-doc-approval-networking@1.0.0 test
> node --test test/*.test.js

TAP version 13
ok 1 - GET /api/documents and version history return 200 OK
ok 2 - Approval permissions enforce 401 Unauthorized and 403 Forbidden
ok 3 - Version history concurrency guard returns 409 Conflict on stale version, 200 OK on current version
ok 4 - CORS preflight reproduction: broken mode omits custom headers; fixed mode allows them
1..4
# tests 4
# pass 4
# fail 0
```

```text
> day9-doc-approval-networking@1.0.0 repro
> node scripts/repro-cors-failure.js

=== 1. Reproduce CORS Preflight Failure (CORS_MODE=broken) ===
OPTIONS status: 204
Access-Control-Allow-Origin: http://127.0.0.1:3100
Access-Control-Allow-Headers: Content-Type
Diagnosis: Browser requested [authorization, x-user-role, x-expected-version], but server only returned 'Content-Type'. Browser aborts the POST before sending it!

=== 2. Apply Fix (CORS_MODE=fixed) & Re-test Preflight ===
OPTIONS status: 204
Access-Control-Allow-Origin: http://127.0.0.1:3100
Access-Control-Allow-Headers: Content-Type, Authorization, X-User-Role, X-Expected-Version

=== 3. Verify Workflow HTTP Statuses After CORS Fix ===
Approver POST /approve (v3) -> 200 {
  message: 'Document doc-101 v3 approved',
  documentId: 'doc-101',
  currentVersion: 3,
  status: 'approved',
  approval: {
    status: 'approved',
    by: 'carol@docflow.internal',
    at: '2026-12-03T04:28:15.974Z',
    note: 'Verified after CORS fix'
  }
}
```

## Trade-off Note

- **Explicit CORS origin allowlist + 10-minute preflight cache (`Access-Control-Max-Age: 600`)**: Using an explicit allowlist (`http://127.0.0.1:3100`) with `Vary: Origin` instead of `Access-Control-Allow-Origin: *` is required for strict origin isolation on authenticated approval endpoints. Caching preflight responses for 600s avoids an extra `OPTIONS` round-trip on every approval click, with the trade-off that CORS header policy changes take up to 10 minutes to propagate to existing browser sessions.
- **Optimistic version locking (`X-Expected-Version` -> `409 Conflict`)**: Choosing stateless optimistic concurrency over pessimistic server-side document locks keeps the HTTP API simple and prevents orphaned locks if an approver closes their browser, at the trade-off that an approver must refresh and re-review if an editor publishes a new version mid-review.
