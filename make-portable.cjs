const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const dist = path.join(root, 'dist');
const release = path.join(root, 'release');
const htmlPath = path.join(dist, 'index.html');

if (!fs.existsSync(htmlPath)) {
  throw new Error('Production build missing. Run npm run build first.');
}

let html = fs.readFileSync(htmlPath, 'utf8');

html = html.replace(
  /<link[^>]+href="([^"]+\.css)"[^>]*>/i,
  (tag, assetPath) => {
    const asset = path.join(dist, assetPath.replace(/^\.\//, '').replace(/^\//, ''));
    if (!fs.existsSync(asset)) throw new Error('CSS asset missing: ' + assetPath);
    return '<style>\n' + fs.readFileSync(asset, 'utf8') + '\n</style>';
  }
);

html = html.replace(
  /<script type="module"[^>]+src="([^"]+\.js)"[^>]*><\/script>/i,
  (tag, assetPath) => {
    const asset = path.join(dist, assetPath.replace(/^\.\//, '').replace(/^\//, ''));
    if (!fs.existsSync(asset)) throw new Error('JavaScript asset missing: ' + assetPath);
    return '<script type="module">\n' + fs.readFileSync(asset, 'utf8') + '\n<\/script>';
  }
);

if (/\b(src|href)="(?:\.\/)?assets\//i.test(html)) {
  throw new Error('Portable HTML still contains external asset references.');
}
if (!html.includes('<style>') || !html.includes('<script type="module">')) {
  throw new Error('Could not inline the game CSS and JavaScript.');
}

fs.mkdirSync(release, { recursive: true });
const output = path.join(release, 'NEON-HEIST-Offline.html');
fs.writeFileSync(output, html, 'utf8');
console.log('Created self-contained offline game:', output);
console.log('File size:', (fs.statSync(output).size / 1024 / 1024).toFixed(2), 'MB');
