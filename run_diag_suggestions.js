const fs = require('fs');
const path = require('path');

const IGNORE_DIRS = ['node_modules', '.git', 'dist', 'build', '.next', '.firebase', '.vercel', 'coverage'];
const ALLOWED_EXT = /\.(js|jsx|ts|tsx|mjs|cjs)$/i;
const SEARCH_TERMS = [
  'sugerencia especial',
  'no, gracias',
  'motor de sugerencias',
  '/dashboard/suggestions',
  'upsell',
  'cross-sell',
  'crosssell',
  'suggest',
  'recommend',
  'mostradas',
  'aceptadas'
];

function walk(dir, callback) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (e) {
    return;
  }
  for (const entry of entries) {
    if (IGNORE_DIRS.includes(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath, callback);
    } else if (entry.isFile() && ALLOWED_EXT.test(entry.name)) {
      callback(fullPath);
    }
  }
}

console.log('=== 1. ARCHIVOS RELACIONADOS CON SUGGEST/CHAT/ASSISTANT ===');
const matchedFileNames = [];
walk(process.cwd(), (filePath) => {
  const rel = path.relative(process.cwd(), filePath);
  if (/(suggest|upsell|chat|assistant|bot|order|pedido|dashboard)/i.test(rel)) {
    matchedFileNames.push(rel);
  }
});
console.log(matchedFileNames.join('\n') || '(ninguno)');

console.log('\n=== 2. BÚSQUEDA DE TÉRMINOS EN CÓDIGO ===');
const matchesByFile = {};
walk(process.cwd(), (filePath) => {
  let content;
  try {
    content = fs.readFileSync(filePath, 'utf8');
  } catch (e) {
    return;
  }
  const lines = content.split(/\r?\n/);
  const rel = path.relative(process.cwd(), filePath);
  lines.forEach((line, idx) => {
    const lower = line.toLowerCase();
    const hit = SEARCH_TERMS.find((term) => lower.includes(term));
    if (hit) {
      if (!matchesByFile[rel]) matchesByFile[rel] = [];
      matchesByFile[rel].push(`  L${idx + 1} [${hit}]: ${line.trim().slice(0, 140)}`);
    }
  });
});

for (const [file, hits] of Object.entries(matchesByFile)) {
  console.log(`\n📄 ${file} (${hits.length} coincidencias)`);
  hits.slice(0, 25).forEach((h) => console.log(h));
  if (hits.length > 25) console.log(`  ... y ${hits.length - 25} más`);
}
console.log('\n=== FIN DEL DIAGNÓSTICO INICIAL ===');
