'use strict';

const http = require('node:http');
const path = require('node:path');
const { createLogger } = require('../src/logger');

const port = Number(process.env.PORT || 18080);
const host = process.env.HOST || '127.0.0.1';
const logFile = path.resolve(__dirname, '..', 'logs', 'stale-gtfs-feed.log');
const logger = createLogger(logFile);

const server = http.createServer((_req, res) => {
  res.writeHead(503, { 'Content-Type': 'application/json' });
  res.end(
    JSON.stringify({
      service: 'stale-gtfs-feed',
      message: 'Legacy GTFS feed worker still holding port'
    })
  );
});

server.listen(port, host, () => {
  logger.warn('Legacy GTFS feed worker occupying port', { host, port, pid: process.pid });
});

function shutdown() {
  logger.info('Legacy GTFS feed worker shutting down', { pid: process.pid, port });
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
