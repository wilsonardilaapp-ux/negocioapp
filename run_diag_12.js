const fs = require('fs');
const path = require('path');

const IGNORE = new Set(['node_modules', '.git', '.next', 'dist', 'build', '.firebase']);
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE.has(e.name)) continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, out);
    else if (/\.(ts|tsx|js|jsx|json|rules)$/.test(e.name)) out.push(f);
  }
  return out;
}

console.log('=== 1. REFERENCIAS A tracking_events / trackingQueryService / TrackingEvent ===');
for (const f of walk('src')) {
  const txt = fs.readFileSync(f, 'utf8');
  if (/tracking_events|trackingQueryService|TrackingEvent/.test(txt)) {
    const lines = txt.split('\n').map((l, i) => ({ l, n: i + 1 })).filter(x => /tracking_events|trackingQueryService|TrackingEvent/.test(x.l));
    console.log(f);
    lines.forEach(x => console.log(`  ${x.n}: ${x.l.trim()}`));
  }
}

console.log('\n=== 2. firebase.json ===');
if (fs.existsSync('firebase.json')) {
  console.log(fs.readFileSync('firebase.json', 'utf8'));
} else {
  console.log('No existe firebase.json');
}

console.log('\n=== 3. DIFF firestore.rules vs src/firestore.rules ===');
const r1 = fs.existsSync('firestore.rules') ? fs.readFileSync('firestore.rules', 'utf8') : null;
const r2 = fs.existsSync('src/firestore.rules') ? fs.readFileSync('src/firestore.rules', 'utf8') : null;
console.log('firestore.rules existe:', !!r1, 'len:', r1?.length);
console.log('src/firestore.rules existe:', !!r2, 'len:', r2?.length);
console.log('Son idénticos:', r1 === r2);
if (r2) {
  const lines = r2.split('\n');
  lines.forEach((l, i) => {
    if (/tracking_events/.test(l)) {
      console.log(`src/firestore.rules:${i + 1}: ${lines.slice(Math.max(0, i - 1), i + 4).join('\n')}`);
    }
  });
}
