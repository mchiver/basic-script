/*
 * Serves the page on localhost: a browser gives a page real folders only over https or from
 * localhost. The Studio's files come from editor/web/dist, which "npm run build" in editor/ makes.
 * Run it with: node serve.js, and open the address it prints in Chrome or Edge.
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const DIST = path.join(__dirname, '..', '..', '..', 'editor', 'web', 'dist');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.map': 'application/json' };

/* The file a request is for, or nothing: the two files of this folder, and what is in dist. */
function fileFor(url) {
  const asked = url.split('?')[0];
  if (asked === '/' || asked === '/index.html') return path.join(__dirname, 'index.html');
  if (asked === '/app.js') return path.join(__dirname, 'app.js');
  const inDist = /^\/dist\/([\w.-]+)$/.exec(asked);
  if (inDist) return path.join(DIST, inDist[1]);
  return null;
}

function serve(port) {
  const server = http.createServer(function (request, response) {
    const file = fileFor(request.url);
    fs.readFile(file || '', function (error, content) {
      if (error) {
        response.writeHead(404);
        response.end('Not here.');
        return;
      }
      response.writeHead(200, { 'Content-Type': (TYPES[path.extname(file)] || 'application/octet-stream') + '; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end(content);
    });
  });
  return new Promise(function (resolve) { server.listen(port, '127.0.0.1', function () { resolve(server); }); });
}

module.exports = { serve };

if (require.main === module) {
  if (!fs.existsSync(path.join(DIST, 'basic-editor.js'))) {
    console.log('The Studio is not built. In ' + path.join(DIST, '..', '..') + ': npm install, then npm run build.');
    process.exit(1);
  }
  serve(Number(process.env.PORT) || 8124).then(function (server) {
    console.log('http://localhost:' + server.address().port + '/');
  });
}
