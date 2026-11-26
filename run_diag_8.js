const fs = require('fs');
const { execSync } = require('child_process');

console.log('=== 1. GIT SHOW 9be5a2c (solo catalog, pedidos-por-canal, purchase-modal) ===');
console.log(execSync('git show 9be5a2c -- "src/app/(public)/catalog/[businessId]/page.tsx" "src/app/(dashboard)/dashboard/medicion/pedidos-por-canal/page.tsx"', { encoding: 'utf8' }));

console.log('\n=== 2. GIT SHOW 7a73d4b ===');
console.log(execSync('git show 7a73d4b', { encoding: 'utf8' }));

console.log('\n=== 3. GIT LOG -n 5 purchase-modal.tsx ===');
console.log(execSync('git log -n 5 --oneline --stat -- src/components/catalogo/purchase-modal.tsx', { encoding: 'utf8' }));

console.log('\n=== 4. NON-BLOCKING-UPDATES ===');
if (fs.existsSync('src/firebase/non-blocking-updates.ts')) {
  console.log(fs.readFileSync('src/firebase/non-blocking-updates.ts', 'utf8'));
} else if (fs.existsSync('src/firebase/non-blocking-updates.tsx')) {
  console.log(fs.readFileSync('src/firebase/non-blocking-updates.tsx', 'utf8'));
}
