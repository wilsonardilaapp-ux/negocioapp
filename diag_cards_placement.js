const fs = require('fs');

function inspectFile(filePath) {
  console.log(`\n====================================================`);
  console.log(`REVISIÓN EN: ${filePath}`);
  console.log(`====================================================`);
  try {
    const lines = fs.readFileSync(filePath, 'utf8').split('\n');
    lines.forEach((line, idx) => {
      if (line.includes('QrDownloadMenu') || line.includes('Tarjetas de seguimiento') || line.includes('Generador de Enlaces')) {
        const start = Math.max(0, idx - 8);
        const end = Math.min(lines.length, idx + 12);
        console.log(`--- Línea ${idx + 1} ---`);
        console.log(lines.slice(start, end).join('\n'));
        console.log('----------------------------------------------------');
      }
    });
  } catch (e) {
    console.error(`Error al leer ${filePath}:`, e.message);
  }
}

inspectFile('src/components/share-cards/ShareCardsSection.tsx');
inspectFile('src/app/(dashboard)/dashboard/medicion/pedidos-por-canal/page.tsx');
