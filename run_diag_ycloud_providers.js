const fs = require('fs');

function printLines(file, start = 1, end = 200) {
  console.log(`\n==================== ${file} (L${start}-${end}) ====================`);
  if (!fs.existsSync(file)) { console.log('(NO EXISTE)'); return; }
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.slice(start - 1, end).forEach((l, i) => {
    console.log(`${String(start + i).padStart(4, ' ')} | ${l}`);
  });
}

printLines('src/services/whatsapp-factory.ts', 1, 100);
printLines('src/services/providers/ycloud-provider.ts', 1, 100);
printLines('src/models/chatbot-config.ts', 1, 60);
printLines('src/models/integration.ts', 1, 50);
printLines('firestore.rules', 200, 350);
