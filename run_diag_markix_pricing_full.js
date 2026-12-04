const fs = require('fs');
const path = require('path');

const TERMS = [
  'servicio markix',
  'precio cliente',
  'precio base',
  'tarifa de servicio',
  'cargo de servicio',
  'serviceFee',
  'calcularPrecioCliente',
  'calcularTarifaServicio'
];

console.log('=== 1. BÚSQUEDA GLOBAL EN src/ ===');
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', '.next', 'dist', 'build'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
      const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
      lines.forEach((l, i) => {
        const lower = l.toLowerCase();
        const hit = TERMS.find(t => lower.includes(t.toLowerCase()));
        if (hit) {
          console.log(`${path.relative(process.cwd(), full)}:${i + 1} [${hit}]: ${l.trim().slice(0, 140)}`);
        }
      });
    }
  }
}
walk(path.join(process.cwd(), 'src'));

function printLines(file, start = 1, end = 9999) {
  console.log(`\n==================== ${file} (L${start}-${end}) ====================`);
  if (!fs.existsSync(file)) { console.log('(NO EXISTE)'); return; }
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.slice(start - 1, end).forEach((l, i) => {
    console.log(`${String(start + i).padStart(4, ' ')} | ${l}`);
  });
}

printLines('src/components/catalogo/product-form.tsx', 1, 300);
printLines('src/components/catalogo/product-view-modal.tsx', 1, 250);
printLines('src/components/catalogo/product-card.tsx', 1, 160);
