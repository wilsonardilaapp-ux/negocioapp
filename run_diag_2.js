const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const IGNORE = new Set(['node_modules', '.git', '.next', 'dist', 'build', '.firebase']);

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE.has(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|js|jsx|rules)$/.test(e.name)) out.push(path.relative(process.cwd(), full));
  }
  return out;
}

console.log('=== 1. GIT LOG (últimos 20) ===');
try {
  console.log(execSync('git log -n 20 --oneline', { encoding: 'utf8' }));
} catch (e) { console.log(e.message); }

const allFiles = walk('src');

console.log('=== 2. ARCHIVOS RELACIONADOS CON MEDICIóN / CANAL / CATALOGO / TRACKING ===');
console.log(allFiles.filter(f => /medicion|canal|channel|catalog|track|attribution|origen|share-cards|public-tracking/i.test(f)).join('\n'));

console.log('\n=== 3. BÚSQUEDA EXACTA DE TEXTOS DEL DASHBOARD ===');
const exactTerms = ['Origen de los Pedidos', 'Pedidos por Canal', 'IMPORT MANUAL', 'LANDING PAGE', 'QR GENERAL', 'DIRECTORIO DE MARKIX', 'pedidos-por-canal'];
for (const f of allFiles) {
  const txt = fs.readFileSync(f, 'utf8');
  const hits = exactTerms.filter(t => txt.toLowerCase().includes(t.toLowerCase()));
  if (hits.length > 0) console.log(`${f} -> [${hits.join(', ')}]`);
}

function dump(file) {
  if (!fs.existsSync(file)) { console.log(`\n[NO EXISTE: ${file}]`); return; }
  console.log(`\n=== ARCHIVO: ${file} ===`);
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  lines.forEach((l, i) => console.log(`${String(i + 1).padStart(3, ' ')}: ${l}`));
}

dump('src/lib/tracking/attribution.ts');
dump('src/types/tracking.ts');
dump('src/services/billing/tracking-service.ts');
dump('src/services/billing/tracking-query-service.ts');
