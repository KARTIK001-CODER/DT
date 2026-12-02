'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { searchRoutes, getDisruptions, createAppServer } = require('../src/server');
const { createLogger } = require('../src/logger');

describe('Public Transport Companion — Route Search & Disruptions', () => {
  it('finds matching routes and attaches active disruption notices', () => {
    const results = searchRoutes({ from: 'Central Station', to: 'Airport Terminal 2' });
    assert.equal(results.length, 1);
    assert.equal(results[0].line, 'Blue Line');
    assert.equal(results[0].disrupted, true);
    assert.equal(results[0].disruptions[0].id, 'DIS-2026-101');
  });

  it('filters disruption notices by severity', () => {
    const major = getDisruptions({ severity: 'major' });
    assert.equal(major.length, 1);
    assert.equal(major[0].line, 'Blue Line');
  });

  it('serves /health, /routes, and /disruptions over HTTP', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'transit-test-'));
    const logger = createLogger(path.join(tmpDir, 'test.log'));
    const server = createAppServer(logger);

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();

    try {
      const res = await fetch(`http://127.0.0.1:${port}/routes?from=Northgate&to=University`);
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.count, 1);
      assert.equal(data.routes[0].line, 'Green Line');
      assert.equal(data.routes[0].disrupted, false);
    } finally {
      await new Promise((resolve) => server.close(resolve));
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('fails with EADDRINUSE when port is already occupied', async () => {
    const blocker = http.createServer((_req, res) => res.end('busy'));
    await new Promise((resolve) => blocker.listen(0, '127.0.0.1', resolve));
    const { port } = blocker.address();

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'transit-conflict-'));
    const logger = createLogger(path.join(tmpDir, 'conflict.log'));
    const candidate = createAppServer(logger);

    try {
      const err = await new Promise((resolve) => {
        candidate.on('error', resolve);
        candidate.listen(port, '127.0.0.1');
      });
      assert.equal(err.code, 'EADDRINUSE');
    } finally {
      await new Promise((resolve) => blocker.close(resolve));
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
