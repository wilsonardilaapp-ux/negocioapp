const fs = require('fs');

function dump(file) {
  if (!fs.existsSync(file)) { console.log(`\n[NO EXISTE: ${file}]`); return; }
  console.log(`\n=== ARCHIVO: ${file} ===`);
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  lines.forEach((l, i) => console.log(`${String(i + 1).padStart(3, ' ')}: ${l}`));
}

dump('src/app/(public)/catalog/[businessId]/layout.tsx');
dump('src/app/(public)/catalog/[businessId]/page.tsx');
dump('src/app/(dashboard)/dashboard/medicion/pedidos-por-canal/page.tsx');
dump('src/app/(dashboard)/dashboard/medicion/services/metrics.service.ts');
