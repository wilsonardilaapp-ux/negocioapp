const fs = require('fs');
const path = require('path');

const TARGET_FILES = [
  'src/components/catalogo/public-product-card.tsx',
  'src/app/(public)/catalog/[businessId]/page.tsx',
  'src/components/catalogo/cart-drawer.tsx',
  'src/components/catalogo/product-form.tsx',
  'src/components/catalogo/product-card.tsx',
  'src/ai/flows/public-menu-chatbot-flow.ts',
  'src/components/public-menu-chatbot/PublicMenuChatWidget.tsx',
  'src/services/chat-order-service.ts',
  'src/actions/chat-whatsapp-notification.ts',
  'src/components/catalogo/purchase-modal.tsx'
];

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const backupDir = path.join(process.cwd(), '.backups', `pricing-unification-${stamp}`);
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
