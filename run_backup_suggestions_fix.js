const fs = require('fs');
const path = require('path');

const TARGET_FILES = [
  'src/models/public-menu-chatbot.ts',
  'src/ai/flows/suggestion-flow.ts',
  'src/ai/flows/public-menu-chatbot-flow.ts',
  'src/components/public-menu-chatbot/PublicMenuChatWidget.tsx',
  'src/app/(public)/catalog/[businessId]/page.tsx'
];

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const backupDir = path.join(process.cwd(), '.backups', `chat-suggestion-fix-${stamp}`);
fs.mkdirSync(backupDir, { recursive: true });

console.log('=== CREANDO COPIAS DE SEGURIDAD (.bak) ===');
for (const rel of TARGET_FILES) {
  if (!fs.existsSync(rel)) {
    console.error(`❌ No existe el archivo: ${rel}`);
    process.exit(1);
  }
  const bakPath = `${rel}.bak`;
  fs.copyFileSync(rel, bakPath);
  const snapshotPath = path.join(backupDir, rel);
  fs.mkdirSync(path.dirname(snapshotPath), { recursive: true });
  fs.copyFileSync(rel, snapshotPath);
  console.log(`✅ Respaldo creado: ${bakPath}`);
}
console.log(`📁 Copia adicional guardada en: ${path.relative(process.cwd(), backupDir)}`);
