const fs = require('fs');
const path = require('path');

const file = 'src/actions/chat-whatsapp-notification.ts';
if (!fs.existsSync(file)) {
  console.error('❌ No existe:', file);
  process.exit(1);
}
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const backupDir = path.join(process.cwd(), '.backups', `emoji-whatsapp-fix-${stamp}`);
fs.mkdirSync(backupDir, { recursive: true });

fs.copyFileSync(file, `${file}.bak`);
const snap = path.join(backupDir, file);
fs.mkdirSync(path.dirname(snap), { recursive: true });
fs.copyFileSync(file, snap);
console.log(`✅ Respaldo creado: ${file}.bak y ${path.relative(process.cwd(), snap)}`);
