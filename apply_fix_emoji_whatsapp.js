const fs = require('fs');
const { execSync } = require('child_process');

const file = 'src/actions/chat-whatsapp-notification.ts';
if (!fs.existsSync(`${file}.bak`)) {
  fs.copyFileSync(file, `${file}.bak`);
}

let content = fs.readFileSync(file, 'utf8');

const patches = [
  {
    label: 'Reemplazar emoji crudo 🎉 por escape ASCII \\uD83C\\uDF89',
    find: "    orderSummary += `🎉 Ahorraste:   ${formatCurrency(totalPromoSavings).padStart(12)}\\n`;",
    replace: "    orderSummary += `\\uD83C\\uDF89 Ahorraste:   ${formatCurrency(totalPromoSavings).padStart(12)}\\n`;"
  },
  {
    label: 'Usar https://api.whatsapp.com/send directo para evitar corrupción de emojis 4-byte en redirect 302 de wa.me',
    find: "    const manualWhatsappUrl = `https://wa.me/${cleanBusinessPhone}?text=${encodeURIComponent(orderSummary)}`;",
    replace: "    const manualWhatsappUrl = `https://api.whatsapp.com/send?phone=${cleanBusinessPhone}&text=${encodeURIComponent(orderSummary)}`;"
  },
  {
    label: 'Reemplazar emojis crudos en logs por ASCII',
    find: "          console.log(`[ChatWhatsAppNotification] ✅ Pedido ${orderId} enviado vía YCloud al negocio ${businessId}`);",
    replace: "          console.log(`[ChatWhatsAppNotification] [OK] Pedido ${orderId} enviado vía YCloud al negocio ${businessId}`);"
  },
  {
    label: 'Reemplazar ❌ en log de error YCloud por ASCII',
    find: "        console.error(`[ChatWhatsAppNotification] ❌ Falló YCloud para pedido ${orderId}: ${sendResult.error}`);",
    replace: "        console.error(`[ChatWhatsAppNotification] [ERROR] Falló YCloud para pedido ${orderId}: ${sendResult.error}`);"
  },
  {
    label: 'Reemplazar ❌ en log de excepción YCloud por ASCII',
    find: "        console.error(`[ChatWhatsAppNotification] ❌ Excepción YCloud para pedido ${orderId}:`, err?.message || err);",
    replace: "        console.error(`[ChatWhatsAppNotification] [ERROR] Excepción YCloud para pedido ${orderId}:`, err?.message || err);"
  }
];

for (const p of patches) {
  if (!content.includes(p.find)) {
    throw new Error(`[ABORTADO] No se encontró el bloque: ${p.label}`);
  }
  content = content.replace(p.find, p.replace);
  console.log(`  ✔ ${p.label}`);
}

fs.writeFileSync(file, content, 'utf8');
console.log(`💾 Guardado: ${file}`);

console.log('\n=== VERIFICACIÓN 1: U+FFFD (\\xEF\\xBF\\xBD) en archivos del chatbot ===');
const chatFiles = [
  'src/actions/chat-whatsapp-notification.ts',
  'src/services/chat-order-service.ts',
  'src/components/public-menu-chatbot/PublicMenuChatWidget.tsx',
  'src/ai/flows/public-menu-chatbot-flow.ts'
];
let fffdCount = 0;
for (const cf of chatFiles) {
  const c = fs.readFileSync(cf, 'utf8');
  if (c.includes('\uFFFD')) {
    console.error(`❌ Encontrado U+FFFD en ${cf}`);
    fffdCount++;
  }
}
console.log(`Coincidencias U+FFFD en archivos del chatbot: ${fffdCount}`);

console.log('\n=== VERIFICACIÓN 2: Test de code points y encodeURIComponent ===');
const sampleText = [
  '\uD83D\uDEF5', '\uD83C\uDFEC', '\uD83D\uDC64', '\uD83D\uDCF1', '\uD83D\uDCCD',
  '\uD83D\uDED2', '\uD83E\uDDFE', '\uD83D\uDCB0', '\uD83D\uDCB3', '\uD83D\uDE4F', '\uD83C\uDF89'
].join(' ');
const encoded = encodeURIComponent(sampleText);
const expectedCPs = [0x1F6F5, 0x1F3EC, 0x1F464, 0x1F4F1, 0x1F4CD, 0x1F6D2, 0x1F9FE, 0x1F4B0, 0x1F4B3, 0x1F64F, 0x1F389];
const actualCPs = [...sampleText].filter(ch => ch !== ' ').map(ch => ch.codePointAt(0));
console.log('Code points coinciden con checkout manual:', JSON.stringify(actualCPs) === JSON.stringify(expectedCPs));
console.log('Contiene %F0%9F:', encoded.includes('%F0%9F'));
console.log('Contiene %EF%BF%BD:', encoded.includes('%EF%BF%BD'));
console.log('Contiene %25F0:', encoded.includes('%25F0'));

console.log('\n=== VERIFICACIÓN 3: Checkout manual intocable (git diff) ===');
const checkoutDiff = execSync(
  'git diff -- src/components/catalogo/purchase-modal.tsx src/components/catalogo/cart-drawer.tsx src/actions/order-notifications.ts src/services/coupon-service.ts',
  { encoding: 'utf8' }
);
console.log(checkoutDiff ? '❌ ALERTA DIFF:\n' + checkoutDiff : '✅ Checkout manual intacto (diff = 0).');

console.log('\n=== VERIFICACIÓN 4: Diff de chat-whatsapp-notification.ts ===');
console.log(execSync(`git diff -- "${file}"`, { encoding: 'utf8' }) || '(archivo nuevo sin trackear, mostrando líneas editadas):');
const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
[101, 182, 196, 200, 208].forEach(ln => console.log(`  L${ln}: ${lines[ln - 1]}`));

console.log('\n=== VERIFICACIÓN 5: TypeScript y Build ===');
execSync('npx tsc --noEmit', { stdio: 'inherit' });
console.log('✅ TypeScript OK (0 errores).');
execSync('npm run build', { stdio: 'inherit' });
console.log('✅ Build OK.');
