import test from "node:test";
import assert from "node:assert/strict";
import { createApiServer } from "../src/apiServer.js";

async function startTestServer(corsMode = "fixed") {
  const server = createApiServer({
    corsMode,
    allowedOrigins: ["http://127.0.0.1:3100"]
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  return { server, baseUrl: `http://127.0.0.1:${port}` };
}

test("GET /api/documents and version history return 200 OK", async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const listRes = await fetch(`${baseUrl}/api/documents`);
    assert.equal(listRes.status, 200);
    const listBody = await listRes.json();
    assert.equal(listBody.documents.length, 2);

    const verRes = await fetch(`${baseUrl}/api/documents/doc-101/versions`);
    assert.equal(verRes.status, 200);
    const verBody = await verRes.json();
    assert.equal(verBody.currentVersion, 3);
    assert.equal(verBody.versions.length, 3);
  } finally {
    server.close();
  }
});

test("Approval permissions enforce 401 Unauthorized and 403 Forbidden", async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    // Missing Bearer token -> 401
    const unauthRes = await fetch(`${baseUrl}/api/documents/doc-101/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Expected-Version": "3" },
      body: JSON.stringify({ decision: "approve" })
    });
    assert.equal(unauthRes.status, 401);

    // Editor cannot approve -> 403 Forbidden
    const forbiddenRes = await fetch(`${baseUrl}/api/documents/doc-101/approve`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer alice@docflow.internal",
        "X-User-Role": "editor",
        "X-Expected-Version": "3"
      },
      body: JSON.stringify({ decision: "approve" })
    });
    assert.equal(forbiddenRes.status, 403);
    const forbiddenBody = await forbiddenRes.json();
    assert.match(forbiddenBody.error, /lacks approval permission/i);
  } finally {
    server.close();
  }
});

test("Version history concurrency guard returns 409 Conflict on stale version, 200 OK on current version", async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    // Approver tries to approve stale v2 when currentVersion is v3 -> 409 Conflict
    const staleRes = await fetch(`${baseUrl}/api/documents/doc-101/approve`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer carol@docflow.internal",
        "X-User-Role": "approver",
        "X-Expected-Version": "2"
      },
      body: JSON.stringify({ decision: "approve" })
    });
    assert.equal(staleRes.status, 409);
    const staleBody = await staleRes.json();
    assert.equal(staleBody.currentVersion, 3);

    // Approver approves current v3 -> 200 OK
    const okRes = await fetch(`${baseUrl}/api/documents/doc-101/approve`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer carol@docflow.internal",
        "X-User-Role": "approver",
        "X-Expected-Version": "3"
      },
      body: JSON.stringify({ decision: "approve", note: "LGTM" })
    });
    assert.equal(okRes.status, 200);
    const okBody = await okRes.json();
    assert.equal(okBody.status, "approved");
  } finally {
    server.close();
  }
});

test("CORS preflight reproduction: broken mode omits custom headers; fixed mode allows them", async () => {
  const broken = await startTestServer("broken");
  try {
    const preflight = await fetch(`${broken.baseUrl}/api/documents/doc-101/approve`, {
      method: "OPTIONS",
      headers: {
        "Origin": "http://127.0.0.1:3100",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type,authorization,x-user-role,x-expected-version"
      }
    });
    assert.equal(preflight.status, 204);
    const allowedHeaders = preflight.headers.get("access-control-allow-headers") || "";
    assert.equal(allowedHeaders.toLowerCase().includes("authorization"), false);
    assert.equal(allowedHeaders.toLowerCase().includes("x-user-role"), false);
  } finally {
    broken.server.close();
  }

  const fixed = await startTestServer("fixed");
  try {
    const preflight = await fetch(`${fixed.baseUrl}/api/documents/doc-101/approve`, {
      method: "OPTIONS",
      headers: {
        "Origin": "http://127.0.0.1:3100",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type,authorization,x-user-role,x-expected-version"
      }
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get("access-control-allow-origin"), "http://127.0.0.1:3100");
    const allowedHeaders = (preflight.headers.get("access-control-allow-headers") || "").toLowerCase();
    assert.ok(allowedHeaders.includes("authorization"));
    assert.ok(allowedHeaders.includes("x-user-role"));
    assert.ok(allowedHeaders.includes("x-expected-version"));
  } finally {
    fixed.server.close();
  }
});
