const fs = require('fs');
const path = require('path');

console.log('--- 1. CONTENIDO COMPLETO DE QrDownloadMenu.tsx ---');
try {
  console.log(fs.readFileSync('src/components/share-cards/QrDownloadMenu.tsx', 'utf8'));
} catch (e) { console.error(e.message); }

console.log('\n--- 2. DÓNDE SE IMPORTA O USA QrDownloadMenu ---');
const IGNORE_DIRS = ['node_modules', '.git', 'dist', 'build', '.next', '.firebase'];
function findUsage(dir) {
  let list = [];
  try {
    fs.readdirSync(dir).forEach(f => {
      if (IGNORE_DIRS.includes(f)) return;
      const full = path.join(dir, f);
      if (fs.statSync(full).isDirectory()) list.push(...findUsage(full));
      else if (/\.(jsx?|tsx?)$/.test(f)) {
        const c = fs.readFileSync(full, 'utf8');
        if (c.includes('QrDownloadMenu')) list.push(full);
      }
    });
  } catch (e) {}
  return list;
}

const usages = findUsage(process.cwd());
usages.forEach(u => console.log('Usado en:', u));

console.log('\n--- 3. REVISIÓN DE pedidos-por-canal/page.tsx ---');
try {
  const pageContent = fs.readFileSync('src/app/(dashboard)/dashboard/medicion/pedidos-por-canal/page.tsx', 'utf8');
  console.log('Primeras 80 líneas de la página:');
  console.log(pageContent.split('\n').slice(0, 80).join('\n'));
} catch (e) { console.error(e.message); }
