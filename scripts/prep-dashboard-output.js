const fs = require('fs');

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = `${src}/${entry.name}`;
    const d = `${dest}/${entry.name}`;
    entry.isDirectory() ? copyDir(s, d) : fs.copyFileSync(s, d);
  }
}

fs.rmSync('.vercel-dashboard/.vercel/output', { recursive: true, force: true });
fs.mkdirSync('.vercel-dashboard/.vercel/output/static', { recursive: true });

copyDir('dist/dashboard', '.vercel-dashboard/.vercel/output/static');
copyDir('dist/assets', '.vercel-dashboard/.vercel/output/static/assets');

fs.writeFileSync('.vercel-dashboard/.vercel/output/config.json', JSON.stringify({
  version: 3,
  routes: [
    { handle: 'filesystem' },
    { src: '/(.*)', dest: '/index.html' }
  ]
}));

console.log('✓ .vercel-dashboard/.vercel/output ready');
