'use server';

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
