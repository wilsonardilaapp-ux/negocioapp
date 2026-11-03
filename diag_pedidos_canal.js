const fs = require('fs');
const path = require('path');

console.log('====================================================');
console.log('       INICIO DIAGNÓSTICO: ORIGEN DE PEDIDOS        ');
console.log('====================================================');

// 1. Revisar dependencias en package.json (PDF, QR, UI)
try {
  const pkgPath = path.join(process.cwd(), 'package.json');
  if (fs.existsSync(pkgPath)) {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    const allDeps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
    console.log('\n--- 1. DEPENDENCIAS RELEVANTES (QR / PDF / UI) ---');
    const matched = Object.keys(allDeps).filter(d => 
      /pdf|qr|canvas|lucide|heroicon|modal|print/i.test(d)
    );
    matched.forEach(d => console.log(`  - ${d}: ${allDeps[d]}`));
  }
} catch (e) {
  console.error('Error leyendo package.json:', e.message);
}

// 2. Buscar archivos relacionados con la ruta o términos clave
const IGNORE_DIRS = ['node_modules', '.git', 'dist', 'build', '.next', '.firebase'];
const terms = ['pedidos-por-canal', 'Descargar PNG', 'Tarjetas de seguimiento', 'Generador de Enlaces'];

function search(dir) {
  let results = [];
  try {
    const files = fs.readdirSync(dir);
    for (const file of files) {
      if (IGNORE_DIRS.includes(file)) continue;
      const fullPath = path.join(dir, file);
      const stat = fs.statSync(fullPath);
      if (stat.isDirectory()) {
        results = results.concat(search(fullPath));
      } else if (/\.(jsx?|tsx?)$/.test(file)) {
        try {
          const content = fs.readFileSync(fullPath, 'utf8');
          const matchedTerms = terms.filter(t => content.includes(t));
          if (matchedTerms.length > 0 || file.includes('pedidos-por-canal')) {
            results.push({ file: fullPath, matchedTerms });
          }
        } catch (e) {}
      }
    }
  } catch (e) {}
  return results;
}

console.log('\n--- 2. ARCHIVOS CLAVE DETECTADOS ---');
const foundFiles = search(process.cwd());
foundFiles.forEach(f => {
  console.log(`Archivo: ${f.file}`);
  console.log(`  Términos encontrados: ${f.matchedTerms.join(', ')}`);
});

// 3. Extraer fragmento donde está "Descargar PNG" para ver la estructura exacta
console.log('\n--- 3. FRAGMENTOS DONDE APARECE "Descargar PNG" ---');
foundFiles.forEach(f => {
  if (f.matchedTerms.includes('Descargar PNG')) {
    try {
      const lines = fs.readFileSync(f.file, 'utf8').split('\n');
      lines.forEach((line, idx) => {
        if (line.includes('Descargar PNG')) {
          const start = Math.max(0, idx - 12);
          const end = Math.min(lines.length, idx + 12);
          console.log(`\n>>> ${f.file} (Líneas ${start + 1} a ${end}):`);
          console.log(lines.slice(start, end).join('\n'));
        }
      });
    } catch (e) {}
  }
});

console.log('\n====================================================');
console.log('              FIN DEL DIAGNÓSTICO                  ');
console.log('====================================================');
