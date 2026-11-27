const fs = require('fs');
const path = require('path');

const IGNORE = new Set(['node_modules', '.git', '.next', 'dist', 'build', '.firebase', '_backups']);
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE.has(e.name)) continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, out);
    else if (/\.(ts|tsx|css)$/.test(e.name)) out.push(f);
  }
  return out;
}

const files = walk('src');
const targets = ['CatalogHeader', 'catalog-header', 'PublicProductCard', 'public-product-card', 'PublicMenuChatWidget', 'no-scrollbar'];
console.log('=== REFERENCIAS EN src/ ===');
for (const t of targets) {
  const hits = [];
  for (const f of files) {
    const txt = fs.readFileSync(f, 'utf8');
    if (txt.includes(t)) hits.push(f);
  }
  console.log(`${t}:`, hits);
}

console.log('\n=== ARCHIVO: src/components/catalogo/countdown-timer.tsx ===');
if (fs.existsSync('src/components/catalogo/countdown-timer.tsx')) {
  fs.readFileSync('src/components/catalogo/countdown-timer.tsx', 'utf8').split('\n').forEach((l, i) => {
    console.log(`${String(i + 1).padStart(3, ' ')}: ${l}`);
  });
}
