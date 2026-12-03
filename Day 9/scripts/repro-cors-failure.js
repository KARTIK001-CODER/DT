import { createApiServer } from "../src/apiServer.js";

const server = createApiServer({
  corsMode: "broken",
  allowedOrigins: ["http://127.0.0.1:3100"]
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

try {
  console.log("=== 1. Reproduce CORS Preflight Failure (CORS_MODE=broken) ===");
  const brokenPreflight = await fetch(`${baseUrl}/api/documents/doc-101/approve`, {
    method: "OPTIONS",
    headers: {
      "Origin": "http://127.0.0.1:3100",
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "content-type,authorization,x-user-role,x-expected-version"
    }
  });
  console.log("OPTIONS status:", brokenPreflight.status);
  console.log("Access-Control-Allow-Origin:", brokenPreflight.headers.get("access-control-allow-origin"));
  console.log("Access-Control-Allow-Headers:", brokenPreflight.headers.get("access-control-allow-headers"));
  console.log(
    "Diagnosis: Browser requested [authorization, x-user-role, x-expected-version], " +
    "but server only returned 'Content-Type'. Browser aborts the POST before sending it!\n"
  );

  console.log("=== 2. Apply Fix (CORS_MODE=fixed) & Re-test Preflight ===");
  await fetch(`${baseUrl}/__debug/cors-mode`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode: "fixed" })
  });

  const fixedPreflight = await fetch(`${baseUrl}/api/documents/doc-101/approve`, {
    method: "OPTIONS",
    headers: {
      "Origin": "http://127.0.0.1:3100",
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "content-type,authorization,x-user-role,x-expected-version"
    }
  });
  console.log("OPTIONS status:", fixedPreflight.status);
  console.log("Access-Control-Allow-Origin:", fixedPreflight.headers.get("access-control-allow-origin"));
  console.log("Access-Control-Allow-Headers:", fixedPreflight.headers.get("access-control-allow-headers"));

  console.log("\n=== 3. Verify Workflow HTTP Statuses After CORS Fix ===");
  const approveOk = await fetch(`${baseUrl}/api/documents/doc-101/approve`, {
    method: "POST",
    headers: {
      "Origin": "http://127.0.0.1:3100",
      "Content-Type": "application/json",
      "Authorization": "Bearer carol@docflow.internal",
      "X-User-Role": "approver",
      "X-Expected-Version": "3"
    },
    body: JSON.stringify({ decision: "approve", note: "Verified after CORS fix" })
  });
  console.log("Approver POST /approve (v3) ->", approveOk.status, await approveOk.json());
} finally {
  server.close();
}
