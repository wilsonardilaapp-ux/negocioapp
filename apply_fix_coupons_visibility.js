const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

function ensureBackup(filePath) {
  const bak = `${filePath}.bak`;
  if (!fs.existsSync(bak)) {
    fs.copyFileSync(filePath, bak);
    console.log(`🛡️ Respaldo .bak creado automáticamente: ${bak}`);
  }
}

function replaceExact(filePath, replacements) {
  let content = fs.readFileSync(filePath, 'utf8');
  for (const { label, find, replace } of replacements) {
    if (!content.includes(find)) {
      throw new Error(`[ABORTADO] No se encontró el bloque exacto "${label}" en ${filePath}`);
    }
    const occurrences = content.split(find).length - 1;
    if (occurrences !== 1) {
      throw new Error(`[ABORTADO] El bloque "${label}" apareció ${occurrences} veces en ${filePath} (se esperaba 1).`);
    }
    content = content.replace(find, replace);
    console.log(`  ✔ ${filePath} -> ${label}`);
  }
  return content;
}

// 1. ARCHIVO NUEVO: src/actions/public-coupons.ts
const publicCouponsCode = `'use server';

import { getAdminFirestore } from '@/firebase/server-init';
import type { Coupon } from '@/models/coupon';

/**
 * Obtiene en el servidor únicamente los cupones activos y visibles para la pestaña "Cupones"
 * del catálogo público, evitando que cupones no visibles viajen al navegador.
 * Compatibilidad: los cupones sin el campo showInCouponsTab se consideran visibles (true).
 */
export async function getVisibleCatalogCoupons(businessId: string): Promise<Coupon[]> {
  if (!businessId) return [];

  try {
    const db = await getAdminFirestore();
    const snap = await db
      .collection('cupones')
      .where('businessId', '==', businessId)
      .where('activo', '==', true)
      .get();

    const visibleCoupons = snap.docs
      .map((doc) => ({ id: doc.id, ...doc.data() } as Coupon))
      .filter((c) => c.showInCouponsTab !== false);

    return JSON.parse(JSON.stringify(visibleCoupons)) as Coupon[];
  } catch (error) {
    console.error('[getVisibleCatalogCoupons] Error:', error);
    return [];
  }
}
`;

const filesToWrite = [];

// 2. src/models/coupon.ts
{
  const file = 'src/models/coupon.ts';
  ensureBackup(file);
  const updated = replaceExact(file, [
    {
      label: 'Agregar showInCouponsTab?: boolean al modelo Coupon',
      find: `    montoMinimo: number;
    activo: boolean;
    createdAt: string;`,
      replace: `    montoMinimo: number;
    activo: boolean;
    showInCouponsTab?: boolean;
    createdAt: string;`
    }
  ]);
  filesToWrite.push({ file, updated });
}

// 3. src/app/(dashboard)/dashboard/cupones/page.tsx
{
  const file = 'src/app/(dashboard)/dashboard/cupones/page.tsx';
  ensureBackup(file);
  const updated = replaceExact(file, [
    {
      label: 'Agregar handler handleToggleShowInCouponsTab',
      find: `  const handleToggleActive = async (id: string, current: boolean) => {
    try {
      await couponService.updateCoupon(id, { activo: !current });
      toast({ title: 'Estado actualizado' });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Error al actualizar' });
    }
  };`,
      replace: `  const handleToggleActive = async (id: string, current: boolean) => {
    try {
      await couponService.updateCoupon(id, { activo: !current });
      toast({ title: 'Estado actualizado' });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Error al actualizar' });
    }
  };

  const handleToggleShowInCouponsTab = async (id: string, currentVisible: boolean) => {
    try {
      await couponService.updateCoupon(id, { showInCouponsTab: !currentVisible });
      toast({ title: 'Visibilidad en pestaña Cupones actualizada' });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Error al actualizar visibilidad' });
    }
  };`
    },
    {
      label: 'Agregar columna Pestaña Cupones en TableHeader',
      find: `              <TableHead>Estado</TableHead>
              <TableHead className="text-right">Acciones</TableHead>`,
      replace: `              <TableHead>Estado</TableHead>
              <TableHead>Pestaña Cupones</TableHead>
              <TableHead className="text-right">Acciones</TableHead>`
    },
    {
      label: 'Calcular isVisibleInTab en fila de cupón',
      find: `              const isExpired = new Date(coupon.fechaVencimiento) < new Date();
              const limitReached = coupon.limiteUsos > 0 && coupon.usosActuales >= coupon.limiteUsos;`,
      replace: `              const isExpired = new Date(coupon.fechaVencimiento) < new Date();
              const limitReached = coupon.limiteUsos > 0 && coupon.usosActuales >= coupon.limiteUsos;
              const isVisibleInTab = coupon.showInCouponsTab !== false;`
    },
    {
      label: 'Renderizar toggle y etiqueta Visible / No visible en tabla',
      find: `                      ) : (
                        <Badge variant={coupon.activo ? "default" : "secondary"}>
                          {coupon.activo ? 'Activo' : 'Inactivo'}
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">`,
      replace: `                      ) : (
                        <Badge variant={coupon.activo ? "default" : "secondary"}>
                          {coupon.activo ? 'Activo' : 'Inactivo'}
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={isVisibleInTab}
                        onCheckedChange={() => handleToggleShowInCouponsTab(coupon.id, isVisibleInTab)}
                      />
                      <Badge variant={isVisibleInTab ? "default" : "secondary"}>
                        {isVisibleInTab ? 'Visible' : 'No visible'}
                      </Badge>
                    </div>
                  </TableCell>
                  <TableCell className="text-right">`
    },
    {
      label: 'Actualizar colSpan de tabla vacía a 7',
      find: `<TableCell colSpan={6} className="h-32 text-center text-muted-foreground">`,
      replace: `<TableCell colSpan={7} className="h-32 text-center text-muted-foreground">`
    },
    {
      label: 'Inicializar showInCouponsTab: false por defecto en cupones nuevos',
      find: `    montoMinimo: 0,
    activo: true,
  };`,
      replace: `    montoMinimo: 0,
    activo: true,
    showInCouponsTab: false,
  };`
    },
    {
      label: 'Al editar un cupón existente sin el campo, resolver showInCouponsTab como true',
      find: `        setFormData({
          ...coupon,
          fechaVencimiento: new Date(coupon.fechaVencimiento).toISOString().split('T')[0]
        });`,
      replace: `        setFormData({
          ...coupon,
          showInCouponsTab: coupon.showInCouponsTab ?? true,
          fechaVencimiento: new Date(coupon.fechaVencimiento).toISOString().split('T')[0]
        });`
    },
    {
      label: 'Guardar showInCouponsTab en dataToSave',
      find: `        activo: formData.activo ?? true,
        updatedAt: new Date().toISOString(),`,
      replace: `        activo: formData.activo ?? true,
        showInCouponsTab: formData.showInCouponsTab ?? (coupon ? true : false),
        updatedAt: new Date().toISOString(),`
    },
    {
      label: 'Agregar selector Visible en la pestaña de Cupones en CouponDialog',
      find: `          <div className="flex items-center gap-2 pt-2">
            <Switch 
                checked={formData.activo} 
                onCheckedChange={v => setFormData({ ...formData, activo: v })} 
                disabled={isSaving}
            />
            <Label>Cupón Activo</Label>
          
      
    </div>`,
      replace: `          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-2">
              <Switch 
                  checked={formData.activo} 
                  onCheckedChange={v => setFormData({ ...formData, activo: v })} 
                  disabled={isSaving}
              />
              <Label>Cupón Activo</Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch 
                  id="showInCouponsTab"
                  checked={formData.showInCouponsTab ?? false} 
                  onCheckedChange={v => setFormData({ ...formData, showInCouponsTab: v })} 
                  disabled={isSaving}
              />
              <Label htmlFor="showInCouponsTab">
                Visible en la pestaña de Cupones ({(formData.showInCouponsTab ?? false) ? 'Visible' : 'No visible'})
              </Label>
            </div>
          </div>`
    }
  ]);
  filesToWrite.push({ file, updated });
}

// 4. src/app/(public)/catalog/[businessId]/page.tsx
{
  const file = 'src/app/(public)/catalog/[businessId]/page.tsx';
  ensureBackup(file);
  const updated = replaceExact(file, [
    {
      label: 'Importar getVisibleCatalogCoupons',
      find: `import { couponService } from '@/services/coupon-service';`,
      replace: `import { couponService } from '@/services/coupon-service';
import { getVisibleCatalogCoupons } from '@/actions/public-coupons';`
    },
    {
      label: 'Cargar cupones visibles desde el servidor en fetchData',
      find: `                const couponsQuery = query(
                    collection(firestore, 'cupones'),
                    where('businessId', '==', businessId),
                    where('activo', '==', true)
                );
                
                const hybridPlansRef = collection(firestore, 'hybrid_plans');
                const productsSubcollectionRef = collection(firestore, 'businesses', businessId, 'products');
                const [catalogSnap, paymentSnap, couponsSnap, businessSnap, hybridPlansSnap, productsSubSnap] = await Promise.all([
                    getDoc(publicCatalogRef),
                    getDoc(paymentSettingsRef),
                    getDocs(couponsQuery),
                    getDoc(businessRef),
                    getDocs(hybridPlansRef),
                    getDocs(productsSubcollectionRef),
                ]);`,
      replace: `                const hybridPlansRef = collection(firestore, 'hybrid_plans');
                const productsSubcollectionRef = collection(firestore, 'businesses', businessId, 'products');
                const [catalogSnap, paymentSnap, visibleCoupons, businessSnap, hybridPlansSnap, productsSubSnap] = await Promise.all([
                    getDoc(publicCatalogRef),
                    getDoc(paymentSettingsRef),
                    getVisibleCatalogCoupons(businessId),
                    getDoc(businessRef),
                    getDocs(hybridPlansRef),
                    getDocs(productsSubcollectionRef),
                ]);`
    },
    {
      label: 'Asignar visibleCoupons a pageData.coupons',
      find: `                    coupons: couponsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Coupon)),`,
      replace: `                    coupons: visibleCoupons,`
    }
  ]);
  filesToWrite.push({ file, updated });
}

// 5. src/ai/flows/public-menu-chatbot-flow.ts
{
  const file = 'src/ai/flows/public-menu-chatbot-flow.ts';
  ensureBackup(file);
  const updated = replaceExact(file, [
    {
      label: 'Filtrar cupones visibles en servidor para el chatbot',
      find: `      const coupons = couponsSnap.docs.map(doc => ({ ...doc.data(), id: doc.id } as Coupon))
        .filter(c => c.fechaVencimiento >= todayISO);`,
      replace: `      const coupons = couponsSnap.docs.map(doc => ({ ...doc.data(), id: doc.id } as Coupon))
        .filter(c => c.fechaVencimiento >= todayISO && c.showInCouponsTab !== false);`
    }
  ]);
  filesToWrite.push({ file, updated });
}

console.log('\n=== CREANDO SERVER ACTION Y APLICANDO CAMBIOS QUIRÚRGICOS ===');
const newActionPath = 'src/actions/public-coupons.ts';
fs.mkdirSync(path.dirname(newActionPath), { recursive: true });
fs.writeFileSync(newActionPath, publicCouponsCode, 'utf8');
console.log(`🆕 Creado: ${newActionPath}`);

for (const { file, updated } of filesToWrite) {
  fs.writeFileSync(file, updated, 'utf8');
  console.log(`💾 Guardado: ${file}`);
}

console.log('\n=== VERIFICACIÓN CHECKOUT MANUAL Y VALIDACIÓN CUPONES INTOCABLES (diff = 0) ===');
const checkoutDiff = execSync(
  'git diff -- src/components/catalogo/purchase-modal.tsx src/components/catalogo/cart-drawer.tsx src/services/coupon-service.ts',
  { encoding: 'utf8' }
);
console.log(checkoutDiff ? '❌ ALERTA DIFF NO VACÍO:\n' + checkoutDiff : '✅ Checkout manual y coupon-service intactos (diff = 0).');

console.log('\n=== DIFF DE ARCHIVOS MODIFICADOS ===');
const changedDiff = execSync('git diff -- ' + filesToWrite.map(f => `"${f.file}"`).join(' '), { encoding: 'utf8' });
console.log(changedDiff || '(sin cambios)');

console.log('\n=== VERIFICACIÓN TYPESCRIPT, LINT Y BUILD ===');
try {
  execSync('npx tsc --noEmit', { stdio: 'inherit' });
  console.log('✅ TypeScript OK (0 errores).');
  execSync('npm run lint', { stdio: 'inherit' });
  console.log('✅ ESLint OK.');
  execSync('npm run build', { stdio: 'inherit' });
  console.log('✅ Build OK.');
} catch (e) {
  console.error('❌ Falló una verificación (tsc / lint / build).');
  process.exit(1);
}
