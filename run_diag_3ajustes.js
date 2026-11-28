const fs = require('fs');
const path = require('path');

const IGNORE = new Set(['node_modules', '.git', '.next', 'dist', 'build', '.firebase', '_backups']);
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE.has(e.name)) continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, out);
    else if (/\.(ts|tsx|js|jsx)$/.test(e.name)) out.push(f);
  }
  return out;
}

console.log('=== 1. BÚSQUEDA DE "Banner Principal de la Landing Page" Y catalog-header-form ===');
for (const f of walk('src')) {
  const lines = fs.readFileSync(f, 'utf8').split('\n');
  lines.forEach((l, idx) => {
    if (/Banner Principal de la Landing Page|catalog-header-form|CatalogHeaderForm/i.test(l)) {
      console.log(`${f}:${idx + 1}: ${l.trim()}`);
    }
  });
}

function dumpRange(file, start, end) {
  if (!fs.existsSync(file)) { console.log(`[NO EXISTE: ${file}]`); return; }
  console.log(`\n=== ${file} (${start}-${end}) ===`);
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  lines.slice(start - 1, end).forEach((l, i) => console.log(`${String(start + i).padStart(3, ' ')}: ${l}`));
}

dumpRange('src/components/catalogo/catalog-header-form.tsx', 155, 175);
dumpRange('src/components/catalogo/catalog-header-form.tsx', 288, 384);
dumpRange('src/components/catalogo/public-product-card.tsx', 40, 72);
dumpRange('src/app/(public)/catalog/[businessId]/page.tsx', 475, 540);
