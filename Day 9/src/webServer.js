import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, "..", "public");

export function createWebServer(options = {}) {
  const apiBaseUrl = options.apiBaseUrl || "http://127.0.0.1:4100";

  return http.createServer((req, res) => {
    const url = new URL(req.url || "/", "http://127.0.0.1");
    if (req.method === "GET" && url.pathname === "/") {
      const htmlPath = path.join(PUBLIC_DIR, "index.html");
      const html = fs
        .readFileSync(htmlPath, "utf8")
        .replace("__API_BASE_URL__", apiBaseUrl);
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Length": Buffer.byteLength(html)
      });
      return res.end(html);
    }

    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
  });
}
