const fs = require('fs');

console.log('--- 1. ESTRUCTURA DE ShareCardModal.tsx ---');
try {
  const content = fs.readFileSync('src/components/share-cards/ShareCardModal.tsx', 'utf8');
  console.log(content.split('\n').slice(0, 50).join('\n'));
} catch (e) {
  console.log('Error:', e.message);
}

console.log('\n--- 2. EXISTENCIA DE COMPONENTES UI (Dialog, Select, Input) ---');
['dialog.tsx', 'select.tsx', 'button.tsx', 'input.tsx'].forEach(comp => {
  const p = `src/components/ui/${comp}`;
  console.log(`${p}: ${fs.existsSync(p) ? 'EXISTE' : 'NO EXISTE'}`);
});
