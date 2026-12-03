import http from "node:http";
import { createInitialDocuments, ROLE_PERMISSIONS } from "./data/documents.js";

const DEFAULT_ALLOWED_ORIGINS = [
  "http://127.0.0.1:3100",
  "http://localhost:3100"
];

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    ...extraHeaders
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new Error("INVALID_JSON"));
      }
    });
    req.on("error", reject);
  });
}

function buildCorsHeaders(origin, corsMode, allowedOrigins) {
  const headers = { Vary: "Origin" };
  if (!origin || !allowedOrigins.includes(origin)) {
    return headers;
  }

  headers["Access-Control-Allow-Origin"] = origin;
  headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";

  if (corsMode === "broken") {
    // Classic misconfiguration: forgets Authorization, X-User-Role, and X-Expected-Version.
    // Browsers reject the preflight for requests carrying those headers.
    headers["Access-Control-Allow-Headers"] = "Content-Type";
  } else {
    headers["Access-Control-Allow-Headers"] =
      "Content-Type, Authorization, X-User-Role, X-Expected-Version";
    headers["Access-Control-Max-Age"] = "600";
  }
  return headers;
}

function authenticateRequest(req) {
  const auth = req.headers.authorization || "";
  if (!auth.startsWith("Bearer ") || auth.slice(7).trim().length === 0) {
    return { errorStatus: 401, errorMessage: "Missing or invalid Bearer token" };
  }
  const role = String(req.headers["x-user-role"] || "viewer").toLowerCase();
  const permissions = ROLE_PERMISSIONS[role];
  if (!permissions) {
    return { errorStatus: 403, errorMessage: `Unknown role '${role}'` };
  }
  const actor = auth.slice(7).trim();
  return { role, permissions, actor };
}

export function createApiServer(options = {}) {
  const allowedOrigins = options.allowedOrigins || DEFAULT_ALLOWED_ORIGINS;
  let corsMode = options.corsMode || process.env.CORS_MODE || "fixed";
  const documents = createInitialDocuments();

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", "http://127.0.0.1");
    const origin = req.headers.origin;
    const corsHeaders = buildCorsHeaders(origin, corsMode, allowedOrigins);

    if (req.method === "OPTIONS") {
      if (origin && !allowedOrigins.includes(origin)) {
        return sendJson(res, 403, { error: "Origin not allowed by CORS policy" }, corsHeaders);
      }
      res.writeHead(204, corsHeaders);
      return res.end();
    }

    if (req.method === "GET" && url.pathname === "/health") {
      return sendJson(res, 200, { status: "ok", corsMode }, corsHeaders);
    }

    if (req.method === "POST" && url.pathname === "/__debug/cors-mode") {
      try {
        const body = await readJsonBody(req);
        if (body.mode !== "fixed" && body.mode !== "broken") {
          return sendJson(res, 400, { error: "mode must be 'fixed' or 'broken'" }, corsHeaders);
        }
        corsMode = body.mode;
        return sendJson(res, 200, { corsMode }, corsHeaders);
      } catch {
        return sendJson(res, 400, { error: "Invalid JSON body" }, corsHeaders);
      }
    }

    if (req.method === "GET" && url.pathname === "/api/documents") {
      return sendJson(res, 200, { documents }, corsHeaders);
    }

    const versionsMatch = url.pathname.match(/^\/api\/documents\/([^/]+)\/versions$/);
    if (versionsMatch) {
      const doc = documents.find((d) => d.id === versionsMatch[1]);
      if (!doc) {
        return sendJson(res, 404, { error: "Document not found" }, corsHeaders);
      }

      if (req.method === "GET") {
        return sendJson(res, 200, {
          id: doc.id,
          title: doc.title,
          currentVersion: doc.currentVersion,
          status: doc.status,
          versions: doc.versions
        }, corsHeaders);
      }

      if (req.method === "POST") {
        const auth = authenticateRequest(req);
        if (auth.errorStatus) {
          return sendJson(res, auth.errorStatus, { error: auth.errorMessage }, corsHeaders);
        }
        if (!auth.permissions.canCreateVersion) {
          return sendJson(res, 403, {
            error: `Role '${auth.role}' lacks permission to create document versions`
          }, corsHeaders);
        }

        let body;
        try {
          body = await readJsonBody(req);
        } catch {
          return sendJson(res, 400, { error: "Invalid JSON body" }, corsHeaders);
        }

        const summary = String(body.summary || "").trim();
        if (!summary) {
          return sendJson(res, 400, { error: "summary is required" }, corsHeaders);
        }

        const prev = doc.versions[doc.versions.length - 1];
        if (prev && prev.approval.status === "pending") {
          prev.approval.status = "superseded";
        }

        const nextVersion = doc.currentVersion + 1;
        const entry = {
          version: nextVersion,
          author: auth.actor,
          summary,
          createdAt: new Date().toISOString(),
          approval: { status: "pending", by: null, at: null }
        };
        doc.versions.push(entry);
        doc.currentVersion = nextVersion;
        doc.status = "pending_approval";

        return sendJson(res, 201, {
          message: `Created version v${nextVersion}`,
          documentId: doc.id,
          currentVersion: doc.currentVersion,
          version: entry
        }, corsHeaders);
      }
    }

    const approveMatch = url.pathname.match(/^\/api\/documents\/([^/]+)\/approve$/);
    if (approveMatch && req.method === "POST") {
      const doc = documents.find((d) => d.id === approveMatch[1]);
      if (!doc) {
        return sendJson(res, 404, { error: "Document not found" }, corsHeaders);
      }

      const auth = authenticateRequest(req);
      if (auth.errorStatus) {
        return sendJson(res, auth.errorStatus, { error: auth.errorMessage }, corsHeaders);
      }
      if (!auth.permissions.canApprove) {
        return sendJson(res, 403, {
          error: `Role '${auth.role}' lacks approval permission (requires approver or admin)`
        }, corsHeaders);
      }

      let body;
      try {
        body = await readJsonBody(req);
      } catch {
        return sendJson(res, 400, { error: "Invalid JSON body" }, corsHeaders);
      }

      const rawExpected = req.headers["x-expected-version"] ?? body.expectedVersion;
      const expectedVersion = Number(rawExpected);
      if (!Number.isInteger(expectedVersion) || expectedVersion < 1) {
        return sendJson(res, 400, {
          error: "X-Expected-Version header (or expectedVersion body field) must be a positive integer"
        }, corsHeaders);
      }

      if (expectedVersion !== doc.currentVersion) {
        return sendJson(res, 409, {
          error: "Version conflict: document was updated since you loaded it",
          expectedVersion,
          currentVersion: doc.currentVersion
        }, corsHeaders);
      }

      const decision = body.decision === "reject" ? "rejected" : "approved";
      const targetVersion = doc.versions.find((v) => v.version === doc.currentVersion);
      targetVersion.approval = {
        status: decision,
        by: auth.actor,
        at: new Date().toISOString(),
        note: String(body.note || "").trim() || `${decision} via workflow API`
      };
      doc.status = decision;

      return sendJson(res, 200, {
        message: `Document ${doc.id} v${doc.currentVersion} ${decision}`,
        documentId: doc.id,
        currentVersion: doc.currentVersion,
        status: doc.status,
        approval: targetVersion.approval
      }, corsHeaders);
    }

    return sendJson(res, 404, { error: "Route not found" }, corsHeaders);
  });

  server.getCorsMode = () => corsMode;
  return server;
}
