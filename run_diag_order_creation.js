const fs = require('fs');

function printLines(file, start = 1, end = 120) {
  console.log(`\n==================== ${file} (L${start}-${end}) ====================`);
  if (!fs.existsSync(file)) { console.log('(NO EXISTE)'); return; }
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.slice(start - 1, end).forEach((l, i) => {
    console.log(`${String(start + i).padStart(4, ' ')} | ${l}`);
  });
}

printLines('src/components/catalogo/public-product-card.tsx', 1, 130);
printLines('src/app/(dashboard)/dashboard/pedidos/page.tsx', 1, 110);
printLines('src/actions/order-notifications.ts', 1, 100);
printLines('src/services/billing/tracking-service.ts', 1, 100);
printLines('src/firebase/non-blocking-updates.tsx', 1, 80);
