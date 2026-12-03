import { createApiServer } from "./apiServer.js";
import { createWebServer } from "./webServer.js";

const API_PORT = Number(process.env.API_PORT || 4100);
const WEB_PORT = Number(process.env.WEB_PORT || 3100);
const HOST = "127.0.0.1";

const apiServer = createApiServer({
  allowedOrigins: [`http://${HOST}:${WEB_PORT}`, `http://localhost:${WEB_PORT}`]
});
const webServer = createWebServer({
  apiBaseUrl: `http://${HOST}:${API_PORT}`
});

apiServer.listen(API_PORT, HOST, () => {
  console.log(`Approval API listening on http://${HOST}:${API_PORT} (CORS_MODE=${apiServer.getCorsMode()})`);
});

webServer.listen(WEB_PORT, HOST, () => {
  console.log(`Workflow Web UI listening on http://${HOST}:${WEB_PORT}`);
});
