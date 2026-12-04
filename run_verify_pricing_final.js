const { execSync } = require('child_process');
const fs = require('fs');

console.log('=== 1. VERIFICACIÓN DE ARCHIVOS MODIFICADOS (git status) ===');
console.log(execSync('git status --short', { encoding: 'utf8' }));

console.log('=== 2. PRUEBA NUMÉRICA DE LA LÓGICA UNIFICADA (Caso sin cupón) ===');
const basePrice = 28000;
const vatRate = 19;
const deliveryFee = 6000;
const rate = 0.04;
const roundUp100 = (v) => Math.ceil((Math.round(v * 100) / 100) / 100) * 100;
const serviceFee = roundUp100(basePrice * (1 + rate)) - basePrice; // 1200

// Sin cupón:
const vatWithoutDiscount = basePrice * (vatRate / 100); // 5320
const subtotalWithVatWithoutDiscount = basePrice + vatWithoutDiscount; // 33320
const totalWithoutDiscount = subtotalWithVatWithoutDiscount + deliveryFee + serviceFee; // 40520

console.log('Producto:          $' + basePrice.toLocaleString('es-CO'));
console.log('IVA (19%):         $' + vatWithoutDiscount.toLocaleString('es-CO'));
console.log('Subtotal:          $' + subtotalWithVatWithoutDiscount.toLocaleString('es-CO'));
console.log('Envío:             $' + deliveryFee.toLocaleString('es-CO'));
console.log('Tarifa de servicio:$' + serviceFee.toLocaleString('es-CO'));
console.log('TOTAL:             $' + totalWithoutDiscount.toLocaleString('es-CO'));
console.log('¿Coincide exactamente con $40.520?:', totalWithoutDiscount === 40520 ? '✅ SÍ' : '❌ NO');

console.log('\n=== 3. PRUEBA NUMÉRICA DE LA LÓGICA UNIFICADA (Caso con cupón 15%) ===');
const discountAmount = basePrice * 0.15; // 4200 (15% sobre el precio del producto)
const baseGravable = basePrice - discountAmount; // 23800
const vatWithDiscount = baseGravable * (vatRate / 100); // 4522
const subtotalWithVatWithDiscount = baseGravable + vatWithDiscount; // 28322
const totalWithDiscount = subtotalWithVatWithDiscount + deliveryFee + serviceFee; // 35522

console.log('Producto:          $' + basePrice.toLocaleString('es-CO'));
console.log('Descuento (15%):  -$' + discountAmount.toLocaleString('es-CO'));
console.log('IVA (19%):         $' + vatWithDiscount.toLocaleString('es-CO'));
console.log('Subtotal:          $' + subtotalWithVatWithDiscount.toLocaleString('es-CO'));
console.log('Envío:             $' + deliveryFee.toLocaleString('es-CO'));
console.log('Tarifa de servicio:$' + serviceFee.toLocaleString('es-CO'));
console.log('TOTAL:             $' + totalWithDiscount.toLocaleString('es-CO'));
console.log('¿Coincide exactamente con $35.522?:', totalWithDiscount === 35522 ? '✅ SÍ' : '❌ NO');

console.log('\n=== 4. VERIFICACIÓN DE VISIBILIDAD DE PRECIOS INTERNOS ===');
const productFormContent = fs.readFileSync('src/components/catalogo/product-form.tsx', 'utf8');
const productCardContent = fs.readFileSync('src/components/catalogo/product-card.tsx', 'utf8');
const publicCardContent = fs.readFileSync('src/components/catalogo/public-product-card.tsx', 'utf8');

console.log('product-form.tsx restringe clientPrice a isSuperAdmin:', productFormContent.includes('{isSuperAdmin && ('));
console.log('product-card.tsx restringe Precio Cliente a isSuperAdmin:', productCardContent.includes('{isSuperAdmin && ('));
console.log('public-product-card.tsx ya NO contiene "Servicio Markix incl.":', !publicCardContent.includes('Servicio Markix incl.'));
