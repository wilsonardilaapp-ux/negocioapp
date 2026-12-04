const fs = require('fs');

function printLines(file, start = 1, end = 9999) {
  console.log(`\n==================== ${file} (L${start}-${end}) ====================`);
  if (!fs.existsSync(file)) { console.log('(NO EXISTE)'); return; }
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.slice(start - 1, end).forEach((l, i) => {
    console.log(`${String(start + i).padStart(4, ' ')} | ${l}`);
  });
}

printLines('src/components/catalogo/product-form.tsx', 301, 470);
printLines('src/app/(dashboard)/dashboard/catalogo/page.tsx', 180, 260);
printLines('src/app/(dashboard)/dashboard/catalogo/page.tsx', 560, 625);
printLines('src/app/(dashboard)/dashboard/pedidos/print/[orderId]/page.tsx', 1, 200);
printLines('src/components/billing/ProductCatalog.tsx', 1, 100);
