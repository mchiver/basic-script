#!/usr/bin/env node
/* Serves this folder on localhost, for the sample page: browsers give folders only to https and localhost. */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.map': 'application/json', '.bas': 'text/plain' };
const FILES = /^\/(index\.html|sample\.js|dist\/[\w.-]+)$/;

function serve(port) {
  const server = http.createServer(function (request, response) {
    const asked = request.url.split('?')[0];
    const name = asked === '/' ? '/index.html' : asked;
    const match = FILES.exec(name);
    fs.readFile(match ? path.join(__dirname, match[1]) : '', function (error, content) {
      if (error) {
        response.writeHead(404);
        response.end('Not here.');
        return;
      }
      response.writeHead(200, { 'Content-Type': (TYPES[path.extname(name)] || 'application/octet-stream') + '; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end(content);
    });
  });
  return new Promise(function (resolve) { server.listen(port, '127.0.0.1', function () { resolve(server); }); });
}

module.exports = { serve };

if (require.main === module) {
  serve(Number(process.env.PORT) || 8123).then(function (server) { console.log('http://localhost:' + server.address().port + '/'); });
}
