const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const IGNORE_DIRS = new Set(['node_modules', '.git', '.next', 'dist', 'build', '.firebase', '.idx', '.vscode']);

function listTree(dir, depth = 0, maxDepth = 4) {
  if (depth > maxDepth) return [];
  let out = [];
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entries) {
      if (IGNORE_DIRS.has(e.name)) continue;
      const full = path.join(dir, e.name);
      const rel = path.relative(process.cwd(), full);
      if (e.isDirectory()) {
        out.push(rel + '/');
        out = out.concat(listTree(full, depth + 1, maxDepth));
      } else if (/\.(ts|tsx|js|jsx|rules|json)$/.test(e.name) && !e.name.includes('run_diag')) {
        out.push(rel);
      }
    }
  } catch (e) {}
  return out;
}

function searchTerms(dir, terms) {
  const results = {};
  terms.forEach(t => results[t] = []);
  function walk(d) {
    try {
      const entries = fs.readdirSync(d, { withFileTypes: true });
      for (const e of entries) {
        if (IGNORE_DIRS.has(e.name) || e.name.startsWith('run_diag')) continue;
        const full = path.join(d, e.name);
        if (e.isDirectory()) walk(full);
        else if (/\.(ts|tsx|js|jsx|rules)$/.test(e.name)) {
          const content = fs.readFileSync(full, 'utf8');
          const lines = content.split('\n');
          terms.forEach(term => {
            const matchedLines = [];
            lines.forEach((line, idx) => {
              if (line.toLowerCase().includes(term.toLowerCase())) {
                matchedLines.push(`${idx + 1}: ${line.trim().slice(0, 120)}`);
              }
            });
            if (matchedLines.length > 0) {
              results[term].push({ file: path.relative(process.cwd(), full), matches: matchedLines.slice(0, 10) });
            }
          });
        }
      }
    } catch (e) {}
  }
  walk(dir);
  return results;
}

console.log('=== 1. GIT LOG (últimos 15 commits) ===');
try {
  console.log(execSync('git log -n 15 --oneline --stat', { encoding: 'utf8' }));
} catch (e) {
  console.log('No git o error:', e.message);
}

console.log('=== 2. ESTRUCTURA RELEVANTE ===');
const tree = listTree(process.cwd(), 0, 5).filter(p =>
  /catalog|medicion|pedidos|track|channel|canal|middleware|firestore\.rules|firebase|analytics|metric/i.test(p)
);
console.log(tree.join('\n'));

console.log('\n=== 3. BÚSQUEDA DE TÉRMINOS CLAVE ===');
const terms = [
  'LANDING PAGE',
  'IMPORT MANUAL',
  'Pedidos por Canal',
  'pedidos-por-canal',
  'alreadyTracked',
  'searchParams',
  'tracking',
  'sessionStorage',
  'localStorage',
  "get('ref')",
  'ref'
];
// Para 'ref' buscamos solo patrones específicos en la siguiente sección; aquí quitamos el genérico 'ref'
const filteredTerms = terms.filter(t => t !== 'ref');
const matches = searchTerms(process.cwd(), filteredTerms);
console.log(JSON.stringify(matches, null, 2));

console.log('\n=== 4. FIRESTORE.RULES (si existe) ===');
['firestore.rules', 'firebase/firestore.rules'].forEach(f => {
  if (fs.existsSync(f)) {
    console.log(`--- ${f} ---`);
    console.log(fs.readFileSync(f, 'utf8'));
  }
});
