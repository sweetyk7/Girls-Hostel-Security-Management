// Run the site on this computer: set HOSTEL_CODE, then `node dev.js`. Data is kept in memory only.
const http = require('http'), fs = require('fs'), path = require('path');
require('./memory-redis.js')();
const handler = require('./api/app.js');
const files = { '/': 'index.html', '/app.js': 'app.js', '/app.css': 'app.css', '/rules.js': 'rules.js' };
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/api/app') {
    let raw = '';
    req.on('data', d => { raw += d; });
    req.on('end', () => {
      try { req.body = JSON.parse(raw || '{}'); } catch { req.body = {}; }
      res.status = code => { res.statusCode = code; return res; };
      res.json = out => res.end(JSON.stringify(out));
      handler(req, res);
    });
    return;
  }
  if (!files[url]) { res.statusCode = 404; return res.end('Not found'); }
  res.setHeader('content-type', types[path.extname(files[url])] + '; charset=utf-8');
  res.end(fs.readFileSync(path.join(__dirname, files[url])));
}).listen(8765, '127.0.0.1', () => console.log('http://127.0.0.1:8765'));
