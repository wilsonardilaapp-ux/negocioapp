const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

console.log('=== 1. GIT SHOW ce6f70a ===');
console.log(execSync('git show ce6f70a --stat', { encoding: 'utf8' }));
console.log(execSync('git show ce6f70a -- src/components/catalogo/purchase-modal.tsx "src/app/(dashboard)/dashboard/medicion/pedidos-por-canal/page.tsx" "src/app/(public)/catalog/[businessId]/page.tsx" src/lib/tracking/', { encoding: 'utf8' }));

console.log('\n=== 2. REFERENCIAS A attribution / tracking_events / origin ===');
function walk(d, out = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const f = path.join(d, e.name);
    if (e.isDirectory()) walk(f, out);
    else if (/\.(ts|tsx)$/.test(e.name)) out.push(f);
  }
  return out;
}
for (const f of walk('src')) {
  const txt = fs.readFileSync(f, 'utf8');
  if (/saveAttribution|getAttribution|markix_attribution_channel|import_manual|registerPublicOrderTracking/.test(txt)) {
    const lines = txt.split('\n').map((l, i) => ({ l, n: i + 1 })).filter(x => /saveAttribution|getAttribution|markix_attribution_channel|import_manual|registerPublicOrderTracking/.test(x.l));
    console.log(f);
    lines.forEach(x => console.log(`  ${x.n}: ${x.l.trim()}`));
  }
}

console.log('\n=== 3. src/models/order.ts ===');
if (fs.existsSync('src/models/order.ts')) {
  console.log(fs.readFileSync('src/models/order.ts', 'utf8'));
}
