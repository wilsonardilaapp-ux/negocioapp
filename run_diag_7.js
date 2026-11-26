const fs = require('fs');
const { execSync } = require('child_process');

function dump(file) {
  if (!fs.existsSync(file)) { console.log(`[NO EXISTE: ${file}]`); return; }
  console.log(`\n=== ARCHIVO: ${file} ===`);
  fs.readFileSync(file, 'utf8').split('\n').forEach((l, i) => {
    console.log(`${String(i + 1).padStart(3, ' ')}: ${l}`);
  });
}

dump('src/actions/public-tracking.ts');
dump('src/components/catalogo/purchase-modal.tsx');

console.log('\n=== GIT LOG ONELINE DE pedidos-por-canal Y catalog ===');
console.log(execSync('git log -n 15 --oneline -- src/app/\\(dashboard\\)/dashboard/medicion/pedidos-por-canal/page.tsx src/app/\\(public\\)/catalog/\\[businessId\\]/page.tsx', { encoding: 'utf8' }));
