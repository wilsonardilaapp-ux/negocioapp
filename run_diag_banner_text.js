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

console.log('=== 1. ESTADO DE catalog-header.tsx (líneas 74-88) ===');
if (fs.existsSync('src/components/catalogo/catalog-header.tsx')) {
  const lines = fs.readFileSync('src/components/catalogo/catalog-header.tsx', 'utf8').split('\n');
  lines.slice(73, 88).forEach((l, i) => console.log(`${74 + i}: ${l}`));
}

console.log('\n=== 2. BÚSQUEDA EN src/ ===');
const patterns = [
  /1920\s*[×xX*]\s*120/i,
  /1920/i,
  /Dimensiones recomendadas/i,
  /Haz clic para subir una imagen o video/i,
  /naturalWidth|naturalHeight|handleBannerUpload/i
];

for (const f of walk('src')) {
  const lines = fs.readFileSync(f, 'utf8').split('\n');
  const hits = [];
  lines.forEach((l, idx) => {
    if (patterns.some(p => p.test(l))) {
      hits.push(`  ${idx + 1}: ${l.trim()}`);
    }
  });
  if (hits.length > 0) {
    console.log(`\n${f}`);
    hits.forEach(h => console.log(h));
  }
}

console.log('\n=== 3. ARCHIVO catalog-header-form.tsx ===');
if (fs.existsSync('src/components/catalogo/catalog-header-form.tsx')) {
  fs.readFileSync('src/components/catalogo/catalog-header-form.tsx', 'utf8')
    .split('\n')
    .forEach((l, i) => console.log(`${String(i + 1).padStart(3, ' ')}: ${l}`));
}
