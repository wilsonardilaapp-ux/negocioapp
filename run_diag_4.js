const fs = require('fs');
const { execSync } = require('child_process');

function dump(file) {
  if (!fs.existsSync(file)) { console.log(`\n[NO EXISTE: ${file}]`); return; }
  console.log(`\n=== ARCHIVO: ${file} ===`);
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  lines.forEach((l, i) => console.log(`${String(i + 1).padStart(3, ' ')}: ${l}`));
}

dump('src/app/(public)/catalog/[businessId]/layout.tsx');
dump('src/app/(public)/catalog/[businessId]/page.tsx');

console.log('\n=== GIT LOG --STAT EN ARCHIVOS CLAVE ===');
try {
  console.log(execSync('git log -n 8 --oneline --stat -- src/app/\\(public\\)/catalog/\\[businessId\\]/page.tsx src/app/\\(dashboard\\)/dashboard/medicion/pedidos-por-canal/page.tsx src/lib/tracking/attribution.ts src/services/billing/tracking-service.ts', { encoding: 'utf8' }));
} catch (e) { console.log(e.message); }
