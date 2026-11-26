const fs = require('fs');
const { execSync } = require('child_process');

console.log('=== 1. GIT LOG COMPLETO DE pedidos-por-canal/page.tsx ===');
console.log(execSync('git log --oneline -- "src/app/(dashboard)/dashboard/medicion/pedidos-por-canal/page.tsx"', { encoding: 'utf8' }));

console.log('=== 2. PRIMER COMMIT DE pedidos-por-canal/page.tsx (marketingStats) ===');
const commits = execSync('git log --format=%H -- "src/app/(dashboard)/dashboard/medicion/pedidos-por-canal/page.tsx"', { encoding: 'utf8' }).trim().split('\n');
const firstCommit = commits[commits.length - 1];
console.log('First commit:', firstCommit);
const firstContent = execSync(`git show ${firstCommit}:src/app/(dashboard)/dashboard/medicion/pedidos-por-canal/page.tsx`, { encoding: 'utf8' });
firstContent.split('\n').forEach((l, i) => {
  if (/orders|marketingStats|tracking_events|allOrders|origin|Ped\./i.test(l)) {
    console.log(`${i + 1}: ${l}`);
  }
});

console.log('\n=== 3. CATALOGO ESTADISTICAS ===');
if (fs.existsSync('src/app/(dashboard)/dashboard/catalogo/estadisticas/page.tsx')) {
  console.log(fs.readFileSync('src/app/(dashboard)/dashboard/catalogo/estadisticas/page.tsx', 'utf8').slice(0, 2000));
}

console.log('\n=== 4. SHARE-CARDS-MODULE ===');
if (fs.existsSync('src/actions/share-cards-module.ts')) {
  console.log(fs.readFileSync('src/actions/share-cards-module.ts', 'utf8'));
}
