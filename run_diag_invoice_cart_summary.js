const fs = require('fs');

function printLines(file, start, end) {
  console.log(`\n=== ${file} (L${start}-${end}) ===`);
  if (!fs.existsSync(file)) { console.log('(NO EXISTE)'); return; }
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.slice(start - 1, end).forEach((l, i) => console.log(`${String(start + i).padStart(4, ' ')} | ${l}`));
}

printLines('src/app/(dashboard)/dashboard/pos/page.tsx', 100, 135);
printLines('src/components/billing/InvoiceCart.tsx', 374, 408);
