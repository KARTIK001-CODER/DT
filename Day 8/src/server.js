'use strict';

const http = require('node:http');
const { URL } = require('node:url');
const { ROUTES, DISRUPTIONS } = require('./data/transitData');
const { createLogger } = require('./logger');

function normalize(value) {
  return String(value || '').trim().toLowerCase();
}

function searchRoutes({ from, to }) {
  const fromQ = normalize(from);
  const toQ = normalize(to);

  const matchingRoutes = ROUTES.filter((route) => {
    const stopsLower = route.stops.map((s) => s.toLowerCase());
    const fromIdx = fromQ ? stopsLower.findIndex((s) => s.includes(fromQ)) : 0;
    const toIdx = toQ ? stopsLower.findIndex((s) => s.includes(toQ)) : stopsLower.length - 1;

    if (fromQ && fromIdx === -1) return false;
    if (toQ && toIdx === -1) return false;
    if (fromQ && toQ && fromIdx >= toIdx) return false;
    return true;
  });

  return matchingRoutes.map((route) => {
    const activeDisruptions = DISRUPTIONS.filter(
      (d) => d.status === 'active' && d.line === route.line
    );
    return {
      ...route,
      disrupted: activeDisruptions.length > 0,
      disruptions: activeDisruptions
    };
  });
}

function getDisruptions({ line, severity } = {}) {
  const lineQ = normalize(line);
  const severityQ = normalize(severity);

  return DISRUPTIONS.filter((d) => {
    if (lineQ && !d.line.toLowerCase().includes(lineQ)) return false;
    if (severityQ && d.severity.toLowerCase() !== severityQ) return false;
    return true;
  });
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function createAppServer(logger = createLogger()) {
  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

    if (req.method === 'GET' && reqUrl.pathname === '/health') {
      return sendJson(res, 200, {
        service: 'public-transport-companion',
        status: 'ok',
        pid: process.pid,
        uptimeSeconds: Math.round(process.uptime())
      });
    }

    if (req.method === 'GET' && reqUrl.pathname === '/routes') {
      const from = reqUrl.searchParams.get('from') || '';
      const to = reqUrl.searchParams.get('to') || '';
      const routes = searchRoutes({ from, to });
      logger.info('Route search served', { from, to, matchCount: routes.length });
      return sendJson(res, 200, {
        query: { from, to },
        count: routes.length,
        routes
      });
    }

    if (req.method === 'GET' && reqUrl.pathname === '/disruptions') {
      const line = reqUrl.searchParams.get('line') || '';
      const severity = reqUrl.searchParams.get('severity') || '';
      const disruptions = getDisruptions({ line, severity });
      logger.info('Disruption notices served', {
        line,
        severity,
        count: disruptions.length
      });
      return sendJson(res, 200, {
        count: disruptions.length,
        disruptions
      });
    }

    logger.warn('Route not found', { method: req.method, path: reqUrl.pathname });
    return sendJson(res, 404, { error: 'Not Found' });
  });

  return server;
}

function startServer({
  port = Number(process.env.PORT || 18080),
  host = process.env.HOST || '127.0.0.1',
  logger = createLogger()
} = {}) {
  const server = createAppServer(logger);

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      logger.error('Failed to bind transit-companion service: port already in use', {
        code: err.code,
        host,
        port,
        hint: 'Inspect port listeners (ss -tulnp / lsof -i or netstat -ano) and stop the conflicting process or change PORT.'
      });
    } else if (err.code === 'EACCES') {
      logger.error('Failed to bind transit-companion service: permission denied for port', {
        code: err.code,
        host,
        port,
        hint: 'Ports below 1024 require root or CAP_NET_BIND_SERVICE on Linux; use an unprivileged port (>= 1024).'
      });
    } else {
      logger.error('Unexpected server startup error', {
        code: err.code || 'UNKNOWN',
        message: err.message,
        host,
        port
      });
    }
    process.exitCode = 1;
  });

  server.listen(port, host, () => {
    logger.info('Public Transport Companion listening', {
      host,
      port,
      endpoints: ['/health', '/routes', '/disruptions']
    });
  });

  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = {
  searchRoutes,
  getDisruptions,
  createAppServer,
  startServer
};
