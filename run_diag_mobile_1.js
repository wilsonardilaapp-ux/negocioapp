const fs = require('fs');

function dump(file) {
  if (!fs.existsSync(file)) { console.log(`\n[NO EXISTE: ${file}]`); return; }
  console.log(`\n=== ARCHIVO: ${file} ===`);
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  lines.forEach((l, i) => console.log(`${String(i + 1).padStart(3, ' ')}: ${l}`));
}

console.log('=== LAYOUTS EN src/app ===');
['src/app/layout.tsx', 'src/app/(public)/layout.tsx', 'src/app/globals.css'].forEach(f => {
  console.log(f, fs.existsSync(f) ? 'EXISTE' : 'NO');
});

dump('src/app/layout.tsx');
dump('src/app/(public)/layout.tsx');
dump('src/app/globals.css');
dump('src/components/catalogo/catalog-header.tsx');
dump('src/components/catalogo/public-product-card.tsx');
