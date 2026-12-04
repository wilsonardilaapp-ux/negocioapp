const fs = require('fs');

function printLines(file, start, end) {
  console.log(`\n=== ${file} (L${start}-${end}) ===`);
  if (!fs.existsSync(file)) { console.log('(NO EXISTE)'); return; }
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.slice(start - 1, end).forEach((l, i) => console.log(`${String(start + i).padStart(4, ' ')} | ${l}`));
}

printLines('src/app/(dashboard)/dashboard/pos/page.tsx', 80, 180);
printLines('src/components/billing/ProductCatalog.tsx', 90, 160);
printLines('src/components/billing/InvoiceCart.tsx', 1, 120);
printLines('src/components/billing/InvoiceCart.tsx', 340, 420);
