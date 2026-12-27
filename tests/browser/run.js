#!/usr/bin/env node
/*
 * Browser tests:  npm run test:browser  [part of a scenario name]
 *
 * Serves the engine files, the forms runtime's files and the test pages from this repository
 * on a free local port, drives headless Chromium through Playwright, and runs each scenario
 * in a fresh browser context. A scenario is registered with scenario(name, body) and gets
 * (context, helpers), where helpers holds base (the address of the server, ending in /) and assert.
 *
 * Playwright's own Chromium is used (npx playwright install chromium). To use a browser
 * that is already installed instead, name it in BROWSER_CHANNEL: chrome or msedge.
 */
'use strict';

const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

const scenarios = [];

/** Registers a scenario: body(context, helpers). */
function scenario(name, body) {
  scenarios.push({ name: name, body: body });
}

/** Serves the engine folder, the forms folder and the pages of this folder, and nothing else. */
function createServer() {
  return http.createServer(function (request, response) {
    const name = decodeURIComponent(request.url.split('?')[0]);
    const served = /^\/engine\/[\w.-]+\.js$/.test(name) || /^\/forms\/[\w.-]+\.(js|css|html)$/.test(name) || /^\/tests\/browser\/[\w.-]+\.html$/.test(name);
    const full = path.join(ROOT, name);
    if (!served || !fs.existsSync(full)) {
      response.writeHead(404, { 'Content-Type': 'text/plain' });
      response.end('Not found');
      return;
    }
    response.writeHead(200, { 'Content-Type': TYPES[path.extname(full)] });
    response.end(fs.readFileSync(full));
  });
}

async function run() {
  const { chromium } = require('playwright');
  const server = createServer();
  await new Promise(function (resolve) { server.listen(0, '127.0.0.1', resolve); });
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch(process.env.BROWSER_CHANNEL ? { channel: process.env.BROWSER_CHANNEL } : {});
  const only = process.argv.slice(2).join(' ').toLowerCase();
  const failed = [];
  let ran = 0;
  try {
    for (const item of scenarios) {
      if (only && item.name.toLowerCase().indexOf(only) < 0) continue;
      ran++;
      const context = await browser.newContext();
      const began = Date.now();
      try {
        await item.body(context, { base: base, assert: assert });
        console.log('ok      ' + item.name + '  (' + (Date.now() - began) + ' ms)');
      } catch (error) {
        failed.push(item.name);
        console.log('FAILED  ' + item.name);
        console.log(String((error && error.stack) || error).split('\n').map(function (line) { return '        ' + line; }).join('\n'));
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
    await new Promise(function (resolve) { server.close(resolve); });
  }
  console.log('\n' + (ran - failed.length) + ' of ' + ran + ' scenarios passed.');
  if (!ran) console.log('No scenario has a name containing "' + only + '".');
  if (failed.length || !ran) process.exitCode = 1;
}

module.exports = { scenario };

if (require.main === module) {
  require('./basic.scenarios');
  require('./forms.scenarios');
  run().catch(function (error) {
    console.error(error);
    process.exit(1);
  });
}
