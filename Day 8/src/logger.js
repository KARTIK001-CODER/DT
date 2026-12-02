'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_LOG_DIR = path.resolve(__dirname, '..', 'logs');
const DEFAULT_LOG_FILE = path.join(DEFAULT_LOG_DIR, 'transit-companion.log');

function createLogger(logFile = process.env.LOG_FILE || DEFAULT_LOG_FILE) {
  const dir = path.dirname(logFile);

  function write(level, message, meta = {}) {
    const entry = {
      timestamp: new Date().toISOString(),
      level,
      pid: process.pid,
      message,
      ...meta
    };
    const line = JSON.stringify(entry);

    if (level === 'ERROR') {
      console.error(line);
    } else {
      console.log(line);
    }

    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.appendFileSync(logFile, `${line}\n`, 'utf8');
    } catch (err) {
      console.error(
        `[logger] Failed to write log file "${logFile}" (${err.code || err.message})`
      );
    }
  }

  return {
    logFile,
    info: (msg, meta) => write('INFO', msg, meta),
    warn: (msg, meta) => write('WARN', msg, meta),
    error: (msg, meta) => write('ERROR', msg, meta)
  };
}

module.exports = {
  createLogger,
  DEFAULT_LOG_FILE
};
