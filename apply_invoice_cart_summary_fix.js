const fs = require('fs');
const { execSync } = require('child_process');

const file = 'src/components/billing/InvoiceCart.tsx';
const bak = `${file}.bak`;
if (!fs.existsSync(bak)) {
  fs.copyFileSync(file, bak);
  console.log(`🛡️ Respaldo creado: ${bak}`);
}

let content = fs.readFileSync(file, 'utf8');

const targetFooter = `      <CardFooter className="flex flex-col gap-1 p-4 bg-slate-900 text-white rounded-t-3xl shadow-2xl">
        <div className="w-full space-y-1.5">
          <div className="flex justify-between text-[11px] font-bold text-slate-400 uppercase tracking-tighter">
            <span>Subtotal Neto</span>
            <span>{formatCurrency(summary.subtotal)}</span>
          </div>
          {summary.serviceFee !== undefined && (
            <div className="flex justify-between text-[11px] font-bold text-amber-400 uppercase tracking-tighter animate-in fade-in slide-in-from-left-1">
              <span>Tarifa de servicio</span>
              <span>+{formatCurrency(summary.serviceFee)}</span>
            </div>
          )}

          {summary.discount > 0 && (
            <div className="flex justify-between text-[11px] font-bold text-red-400 uppercase tracking-tighter animate-in fade-in slide-in-from-left-1">
                <span>Descuento {discountType === 'percent' ? \`(\${discountValue}%)\` : ''}</span>
                <span>-{formatCurrency(summary.discount)}</span>
            </div>
          )}
          <div className="flex justify-between text-[11px] font-bold text-slate-400 uppercase tracking-tighter">
            <span>IVA ({taxRate}%)</span>
            <span>{formatCurrency(summary.tax)}</span>
          </div>
          {summary.tip > 0 && (
            <div className="flex justify-between text-[11px] font-bold text-blue-400 uppercase tracking-tighter animate-in fade-in slide-in-from-left-1">
              <span>Propina / Servicio {tipType === 'percent' ? \`(\${tipAmount}%)\` : ''}</span>
              <span>{formatCurrency(summary.tip)}</span>
            </div>
          )}
          <div className="flex justify-between items-center pt-2 border-t border-slate-800 mt-1">
            <span className="text-xs font-black uppercase tracking-widest text-slate-300">Total a Cobrar</span>
            <span className="text-3xl font-black text-white tracking-tighter">{formatCurrency(summary.total)}</span>
          </div>
        </div>
      </CardFooter>`;

const replacementFooter = `      <CardFooter className="flex flex-col gap-1 p-4 bg-slate-900 text-white rounded-t-3xl shadow-2xl">
        <div className="w-full space-y-1.5">
          <div className="flex justify-between text-[11px] font-bold text-slate-400 uppercase tracking-tighter">
            <span>Valor</span>
            <span>{formatCurrency(summary.subtotal)}</span>
          </div>

          {summary.discount > 0 && (
            <div className="flex justify-between text-[11px] font-bold text-red-400 uppercase tracking-tighter animate-in fade-in slide-in-from-left-1">
                <span>Descuento {discountType === 'percent' ? \`(\${discountValue}%)\` : ''}</span>
                <span>-{formatCurrency(summary.discount)}</span>
            </div>
          )}
          <div className="flex justify-between text-[11px] font-bold text-slate-400 uppercase tracking-tighter">
            <span>IVA ({taxRate}%)</span>
            <span>{formatCurrency(summary.tax)}</span>
          </div>

          {/* Subtotal: Valor + IVA (- Descuento) */}
          <div className="flex justify-between text-[11px] font-black text-white uppercase tracking-tighter pt-1.5 border-t border-slate-800">
            <span>Subtotal</span>
            <span>{formatCurrency((summary.subtotal - summary.discount) + summary.tax)}</span>
          </div>

          {summary.serviceFee !== undefined && summary.serviceFee > 0 && (
            <div className="flex justify-between text-[11px] font-bold text-amber-400 uppercase tracking-tighter animate-in fade-in slide-in-from-left-1">
              <span>Tarifa de servicio</span>
              <span>+{formatCurrency(summary.serviceFee)}</span>
            </div>
          )}

          {summary.tip > 0 && (
            <div className="flex justify-between text-[11px] font-bold text-blue-400 uppercase tracking-tighter animate-in fade-in slide-in-from-left-1">
              <span>Propina / Servicio {tipType === 'percent' ? \`(\${tipAmount}%)\` : ''}</span>
              <span>{formatCurrency(summary.tip)}</span>
            </div>
          )}

          <div className="flex justify-between items-center pt-2 border-t border-slate-800 mt-1">
            <span className="text-xs font-black uppercase tracking-widest text-slate-300">Total a Cobrar</span>
            <span className="text-3xl font-black text-white tracking-tighter">{formatCurrency(summary.total)}</span>
          </div>
        </div>
      </CardFooter>`;

if (!content.includes(targetFooter)) {
  console.error('❌ No se encontró el bloque exacto del footer en', file);
  process.exit(1);
}

content = content.replace(targetFooter, replacementFooter);
fs.writeFileSync(file, content, 'utf8');
console.log('✔ InvoiceCart.tsx reorganizado con el nuevo orden obligatorio');

console.log('\n=== DIFF DE VERIFICACIÓN ===');
console.log(execSync(`git diff -- "${file}"`, { encoding: 'utf8' }));

console.log('\n=== VERIFICACIÓN TYPESCRIPT Y BUILD ===');
execSync('npx tsc --noEmit', { stdio: 'inherit' });
console.log('✅ TypeScript OK (0 errores).');
execSync('npm run build', { stdio: 'inherit' });
console.log('✅ Build OK.');
