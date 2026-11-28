const fs = require('fs');

console.log('=== 1. BLOQUE BANNER EN catalog-header.tsx ===');
const hdr = fs.readFileSync('src/components/catalogo/catalog-header.tsx', 'utf8').split('\n');
hdr.slice(0, 95).forEach((l, i) => console.log(`${String(i + 1).padStart(3, ' ')}: ${l}`));

const files = [
  'src/app/(dashboard)/catalogo/page.tsx',
  'src/app/(dashboard)/dashboard/catalogo/page.tsx',
  'src/components/catalogo/catalog-header-form.tsx',
  'src/app/(public)/catalog/[businessId]/page.tsx'
];

console.log('\n=== 2. USOS DE CatalogHeader ===');
for (const f of files) {
  if (!fs.existsSync(f)) { console.log(`[NO EXISTE: ${f}]`); continue; }
  const lines = fs.readFileSync(f, 'utf8').split('\n');
  console.log(`\n--- ${f} ---`);
  lines.forEach((l, i) => {
    if (/CatalogHeader|catalog-header|banner/i.test(l)) {
      console.log(`  ${i + 1}: ${l}`);
    }
  });
}
