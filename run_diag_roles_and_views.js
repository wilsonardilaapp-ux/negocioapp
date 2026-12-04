const fs = require('fs');
const path = require('path');

console.log('=== 1. USOS DE ProductForm / ProductCard / super_admin ===');
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', '.next', 'dist', 'build'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
      const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
      lines.forEach((l, i) => {
        if (/(ProductForm|ProductCard|super_admin|isSuperAdmin)/.test(l)) {
          console.log(`${path.relative(process.cwd(), full)}:${i + 1}: ${l.trim().slice(0, 140)}`);
        }
      });
    }
  }
}
walk(path.join(process.cwd(), 'src'));

function printLines(file, start, end) {
  console.log(`\n==================== ${file} (L${start}-${end}) ====================`);
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.slice(start - 1, end).forEach((l, i) => console.log(`${String(start + i).padStart(4, ' ')} | ${l}`));
}

printLines('src/components/catalogo/product-view-modal.tsx', 240, 320);
printLines('src/app/(dashboard)/dashboard/catalogo/page.tsx', 625, 720);
printLines('src/app/(dashboard)/dashboard/catalogo/page.tsx', 1, 130);
