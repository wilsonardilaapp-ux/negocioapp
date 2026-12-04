const fs = require('fs');
const path = require('path');

console.log('=== 1. BÚSQUEDA DE U+FFFD (\\xEF\\xBF\\xBD) EN src/ ===');
function scanFFFD(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', '.next', 'dist', 'build'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) scanFFFD(full);
    else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
      const content = fs.readFileSync(full, 'utf8');
      if (content.includes('\uFFFD')) {
        const lines = content.split(/\r?\n/);
        lines.forEach((l, i) => {
          if (l.includes('\uFFFD')) {
            console.log(`⚠️ ${path.relative(process.cwd(), full)}:${i + 1}: ${l}`);
          }
        });
      }
    }
  }
}
scanFFFD(path.join(process.cwd(), 'src'));

function inspectFileEmojis(file, startLine, endLine) {
  console.log(`\n=== ${file} (L${startLine}-${endLine}) ===`);
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  for (let i = startLine - 1; i < Math.min(endLine, lines.length); i++) {
    const line = lines[i];
    const cps = [];
    for (const ch of line) {
      const cp = ch.codePointAt(0);
      if (cp > 0x7F) {
        cps.push(`${ch}(U+${cp.toString(16).toUpperCase().padStart(4, '0')})`);
      }
    }
    console.log(`${String(i + 1).padStart(4, ' ')} | ${line}${cps.length ? '   // NON-ASCII: ' + cps.join(', ') : ''}`);
  }
}

inspectFileEmojis('src/components/catalogo/purchase-modal.tsx', 224, 375);
inspectFileEmojis('src/actions/chat-whatsapp-notification.ts', 40, 230);
inspectFileEmojis('src/components/public-menu-chatbot/PublicMenuChatWidget.tsx', 225, 265);
