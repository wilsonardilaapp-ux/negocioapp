const fs = require('fs');
const { execSync } = require('child_process');

const file = 'src/app/(dashboard)/dashboard/pos/page.tsx';
const bak = `${file}.bak`;
if (!fs.existsSync(bak)) {
  fs.copyFileSync(file, bak);
  console.log(`🛡️ Respaldo creado: ${bak}`);
}

let content = fs.readFileSync(file, 'utf8');

const targetBlock = `  const handleAddToCart = (product: Product) => {
    if (isProcessing) return;
    const rawBase = product.basePrice ?? product.price;
    const effectivePrice = pricingContext ? calcularPrecioCliente(rawBase, pricingContext, 'mesa') : rawBase;
    setLastSaleEvent(null); // Ocultar confirmación previa al iniciar nueva venta
    setCart(prev => {
      const existing = prev.find(item => item.productId === product.id);
      if (existing) {
        return prev.map(item => 
          item.productId === product.id 
            ? { ...item, quantity: item.quantity + 1, subtotal: (item.quantity + 1) * item.unitPrice } 
            : item
        );
      }
      return [...prev, {
        productId: product.id,
        name: product.name,
        quantity: 1,
        unitPrice: effectivePrice,
        subtotal: effectivePrice,
        taxAmount: 0,
        discountAmount: 0
      }];
    });
  };`;

const replacementBlock = `  const handleAddToCart = (product: Product) => {
    if (isProcessing) return;
    const rawBase = product.basePrice ?? product.price;
    setLastSaleEvent(null); // Ocultar confirmación previa al iniciar nueva venta
    setCart(prev => {
      const existing = prev.find(item => item.productId === product.id);
      if (existing) {
        return prev.map(item => 
          item.productId === product.id 
            ? { ...item, quantity: item.quantity + 1, subtotal: (item.quantity + 1) * item.unitPrice } 
            : item
        );
      }
      return [...prev, {
        productId: product.id,
        name: product.name,
        quantity: 1,
        unitPrice: rawBase,
        subtotal: rawBase,
        taxAmount: 0,
        discountAmount: 0
      }];
    });
  };`;

if (!content.includes(targetBlock)) {
  console.error('❌ No se encontró el bloque exacto en', file);
  process.exit(1);
}

content = content.replace(targetBlock, replacementBlock);
fs.writeFileSync(file, content, 'utf8');
console.log('✔ handleAddToCart corregido: Factura Actual ahora usa exactamente el precio base publicado ($45.000)');

console.log('\n=== DIFF DE VERIFICACIÓN ===');
console.log(execSync(`git diff -- "${file}"`, { encoding: 'utf8' }));

console.log('\n=== VERIFICACIÓN TYPESCRIPT ===');
execSync('npx tsc --noEmit', { stdio: 'inherit' });
console.log('✅ TypeScript OK (0 errores).');
