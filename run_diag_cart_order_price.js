const fs = require('fs');
const path = require('path');

function searchTerms(terms) {
  const results = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (['node_modules', '.git', '.next', 'dist', 'build'].includes(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
        const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
        lines.forEach((line, idx) => {
          const lower = line.toLowerCase();
          const hit = terms.find(t => lower.includes(t.toLowerCase()));
          if (hit) results.push(`${path.relative(process.cwd(), full)}:${idx + 1} [${hit}]: ${line.trim().slice(0, 140)}`);
        });
      }
    }
  }
  walk(path.join(process.cwd(), 'src'));
  return results;
}

console.log('=== 1. BÚSQUEDA DE PRICING / MARKIX / PURCHASEMODAL / ORDERS ===');
console.log(searchTerms(['calcularPrecioCliente', 'markix', 'PurchaseModal', 'createOrder']).join('\n'));

function printLines(file, start, end) {
  console.log(`\n=== ${file} (L${start}-${end}) ===`);
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.slice(start - 1, end).forEach((l, i) => console.log(`${String(start + i).padStart(4, ' ')} | ${l}`));
}

printLines('src/app/(public)/catalog/[businessId]/page.tsx', 1, 185);
printLines('src/app/(public)/catalog/[businessId]/page.tsx', 380, 520);
