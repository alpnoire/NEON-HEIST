const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');

const projectDir = __dirname;
const distDir = path.join(projectDir, 'dist');
const indexFile = path.join(distDir, 'index.html');
const port = 0;
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav'
};

if (!fs.existsSync(indexFile)) {
  console.log('Building NEON HEIST for first launch...');
  execFileSync('npm.cmd', ['run', 'build'], { cwd: projectDir, stdio: 'inherit', windowsHide: true });
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405).end();
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }

  const requested = path.resolve(distDir, '.' + pathname);
  if (requested !== distDir && !requested.startsWith(distDir + path.sep)) {
    res.writeHead(403).end();
    return;
  }

  const target = pathname === '/' ? indexFile : requested;
  fs.stat(target, (error, stat) => {
    if (error || !stat.isFile()) {
      res.writeHead(404, { 'Cache-Control': 'no-store' }).end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': mime[path.extname(target).toLowerCase()] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff'
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(target).pipe(res);
  });
});

server.listen(port, '127.0.0.1', () => {
  const activePort = server.address().port;
  const url = 'http://127.0.0.1:' + activePort + '/';
  const local = process.env.LOCALAPPDATA || process.env.TEMP;
  const profile = path.join(local, 'NEON HEIST', 'BrowserProfile');
  fs.mkdirSync(profile, { recursive: true });

  const candidates = [
    path.join(process.env.PROGRAMFILES || 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(process.env.PROGRAMFILES || 'C:\\Program Files', 'Microsoft', 'Edge', 'Application', 'msedge.exe')
  ];
  const browser = candidates.find(file => fs.existsSync(file));

  if (!browser) {
    console.error('Google Chrome or Microsoft Edge is required to open NEON HEIST.');
    server.close();
    process.exit(1);
    return;
  }

  const appWindow = spawn(browser, [
    '--app=' + url,
    '--user-data-dir=' + profile,
    '--no-first-run',
    '--disable-default-apps'
  ], { detached: false, stdio: 'ignore', windowsHide: true });

  appWindow.on('error', error => {
    console.error('Could not start the browser app:', error.message);
    server.close();
    process.exit(1);
  });
  appWindow.on('close', () => server.close());
});

server.on('error', error => {
  console.error('NEON HEIST could not start:', error.message);
  process.exit(1);
});
