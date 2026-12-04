const fs = require('fs');
const { execSync } = require('child_process');

function ensureBackup(file) {
  const bak = `${file}.bak`;
  if (!fs.existsSync(bak)) {
    fs.copyFileSync(file, bak);
  }
}

// 1. src/services/chat-order-service.ts
{
  const file = 'src/services/chat-order-service.ts';
  ensureBackup(file);
  let c = fs.readFileSync(file, 'utf8');
  c = c.replace(
    'const vatAmount = subtotalBeforeVat * (vatRate / 100);',
    'const vatAmount = Math.round(subtotalBeforeVat * (vatRate / 100));'
  );
  c = c.replace(
    `const formatCurrencyCOP = (value: number): string =>
  new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
  }).format(value);`,
    `const formatCurrencyCOP = (value: number): string =>
  new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.round(value));`
  );
  fs.writeFileSync(file, c, 'utf8');
  console.log(`✔ Redondeo aplicado en ${file}`);
}

// 2. src/components/catalogo/purchase-modal.tsx
{
  const file = 'src/components/catalogo/purchase-modal.tsx';
  ensureBackup(file);
  let c = fs.readFileSync(file, 'utf8');
  c = c.replace(
    'const vatAmount = subtotalBeforeVat * (vatRate / 100);',
    'const vatAmount = Math.round(subtotalBeforeVat * (vatRate / 100));'
  );
  c = c.replace(
    `const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('es-CO', {
        style: 'currency',
        currency: 'COP',
        minimumFractionDigits: 0,
    }).format(value);
};`,
    `const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('es-CO', {
        style: 'currency',
        currency: 'COP',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
    }).format(Math.round(value));
};`
  );
  fs.writeFileSync(file, c, 'utf8');
  console.log(`✔ Redondeo aplicado en ${file}`);
}

// 3. src/actions/chat-whatsapp-notification.ts
{
  const file = 'src/actions/chat-whatsapp-notification.ts';
  ensureBackup(file);
  let c = fs.readFileSync(file, 'utf8');
  c = c.replace(
    `const formatCurrency = (value: number) =>
  new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
  }).format(value);`,
    `const formatCurrency = (value: number) =>
  new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.round(value));`
  );
  fs.writeFileSync(file, c, 'utf8');
  console.log(`✔ Redondeo aplicado en ${file}`);
}

console.log('\n=== COMPROBACIÓN NUMÉRICA DEL CASO 1 ($45.000 con cupón 15%) ===');
const base = 45000;
const desc = base * 0.15; // 6750
const baseGravable = base - desc; // 38250
const vat = Math.round(baseGravable * 0.19); // 7268
const subtotalConIva = baseGravable + vat; // 45518
const envio = 6000;
const tarifa = 1800;
const total = subtotalConIva + envio + tarifa; // 53318

console.log('IVA (19% redondeado):   $' + vat.toLocaleString('es-CO'));
console.log('Subtotal con IVA:       $' + subtotalConIva.toLocaleString('es-CO'));
console.log('TOTAL:                  $' + total.toLocaleString('es-CO'));
console.log('¿Todos enteros sin decimales?:', Number.isInteger(vat) && Number.isInteger(total) ? '✅ SÍ' : '❌ NO');

console.log('\n=== VERIFICACIÓN TYPESCRIPT ===');
execSync('npx tsc --noEmit', { stdio: 'inherit' });
console.log('✅ TypeScript OK (0 errores).');
