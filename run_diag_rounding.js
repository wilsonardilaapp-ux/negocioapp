const fs = require('fs');

function printLines(file, start, end) {
  console.log(`\n=== ${file} (L${start}-${end}) ===`);
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.slice(start - 1, end).forEach((l, i) => console.log(`${String(start + i).padStart(4, ' ')} | ${l}`));
}

printLines('src/services/chat-order-service.ts', 195, 225);
printLines('src/components/catalogo/purchase-modal.tsx', 190, 215);
printLines('src/actions/chat-whatsapp-notification.ts', 35, 50);
