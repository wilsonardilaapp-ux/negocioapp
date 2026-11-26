const fs = require('fs');
const { execSync } = require('child_process');

console.log('=== 1. PRIMER COMMIT DE pedidos-por-canal/page.tsx ===');
const firstContent = execSync('git show "b0c3e9d5ce67d9f294c178938652a472c434fb3f:src/app/(dashboard)/dashboard/medicion/pedidos-por-canal/page.tsx"', { encoding: 'utf8' });
firstContent.split('\n').forEach((l, i) => {
  if (/orders|marketingStats|tracking_events|allOrders|origin|ped\./i.test(l)) {
    console.log(`${i + 1}: ${l}`);
  }
});

console.log('\n=== 2. COMMIT defa57d (antes de 7a73d4b) en pedidos-por-canal ===');
const defaContent = execSync('git show "defa57d:src/app/(dashboard)/dashboard/medicion/pedidos-por-canal/page.tsx"', { encoding: 'utf8' });
defaContent.split('\n').forEach((l, i) => {
  if (/orders|marketingStats|tracking_events|allOrders|origin|ped\./i.test(l)) {
    console.log(`${i + 1}: ${l}`);
  }
});

console.log('\n=== 3. CATALOGO ESTADISTICAS ===');
if (fs.existsSync('src/app/(dashboard)/dashboard/catalogo/estadisticas/page.tsx')) {
  console.log(fs.readFileSync('src/app/(dashboard)/dashboard/catalogo/estadisticas/page.tsx', 'utf8').slice(0, 1500));
}

console.log('\n=== 4. SHARE-CARDS-MODULE ===');
if (fs.existsSync('src/actions/share-cards-module.ts')) {
  console.log(fs.readFileSync('src/actions/share-cards-module.ts', 'utf8'));
}
