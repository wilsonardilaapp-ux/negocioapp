const fs = require('fs');
const path = require('path');

function printLines(file, start = 1, end = 9999) {
  console.log(`\n==================== ${file} (L${start}-${end}) ====================`);
  if (!fs.existsSync(file)) { console.log('(NO EXISTE)'); return; }
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.slice(start - 1, end).forEach((l, i) => {
    console.log(`${String(start + i).padStart(4, ' ')} | ${l}`);
  });
}

printLines('src/components/catalogo/cart-drawer.tsx', 1, 200);
printLines('src/services/chat-order-service.ts', 1, 250);
printLines('src/actions/chat-whatsapp-notification.ts', 175, 225);

console.log('\n=== BÚSQUEDA DE serviceFee / basePrice EN src/ ===');
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', '.next', 'dist', 'build'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
      const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
      lines.forEach((l, i) => {
        if (l.includes('serviceFee') || l.includes('basePrice')) {
          console.log(`${path.relative(process.cwd(), full)}:${i + 1}: ${l.trim().slice(0, 140)}`);
        }
      });
    }
  }
}
walk(path.join(process.cwd(), 'src'));
