const fs = require('fs');

function printLines(file, start = 1, end = 9999) {
  console.log(`\n==================== ${file} (L${start}-${end}) ====================`);
  if (!fs.existsSync(file)) { console.log('(NO EXISTE)'); return; }
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.slice(start - 1, end).forEach((l, i) => {
    console.log(`${String(start + i).padStart(4, ' ')} | ${l}`);
  });
}

printLines('src/components/invoice/InvoiceTemplate.tsx', 150, 230);
printLines('src/app/(dashboard)/dashboard/catalogo/page.tsx', 530, 565);
printLines('src/app/(admin)/superadmin/hybrid-billing/page.tsx', 240, 325);
