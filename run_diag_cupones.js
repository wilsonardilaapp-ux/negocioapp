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

console.log('=== 1. BÚSQUEDA DE CUPONES EN src/ ===');
console.log(searchTerms(['cupones', 'couponService', 'Coupon']).join('\n'));

function printLines(file, start = 1, end = 9999) {
  console.log(`\n==================== ${file} (L${start}-${end}) ====================`);
  if (!fs.existsSync(file)) { console.log('(NO EXISTE)'); return; }
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.slice(start - 1, end).forEach((l, i) => {
    console.log(`${String(start + i).padStart(4, ' ')} | ${l}`);
  });
}

printLines('src/models/coupon.ts', 1, 100);
printLines('src/services/coupon-service.ts', 1, 250);
printLines('src/app/(dashboard)/dashboard/cupones/page.tsx', 1, 300);
