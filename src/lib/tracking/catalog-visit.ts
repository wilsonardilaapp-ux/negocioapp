'use client';

import { addDoc, collection, serverTimestamp, type Firestore } from 'firebase/firestore';

const DEBOUNCE_WINDOW_MS = 3000;
const recentMemoryVisits = new Map<string, number>();

function normalizeChannelRef(rawRef: string): string {
  return rawRef
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '');
}

function mapOperationalChannel(
  cleanRef: string
): 'presencial' | 'online' | 'redes_sociales' | 'directo' {
  if (cleanRef === 'qr' || cleanRef === 'mesa' || cleanRef.startsWith('mesa-')) {
    return 'presencial';
  }
  if (
    cleanRef === 'redes' ||
    cleanRef === 'redes_sociales' ||
    cleanRef === 'instagram' ||
    cleanRef === 'facebook'
  ) {
    return 'redes_sociales';
  }
  return 'online';
}

/**
 * Registra una apertura/visita del catálogo con ?ref=<canal> en tracking_events.
 * Usa anti-rebote corto (~3s) para evitar duplicados por StrictMode, doble render o refresh inmediato,
 * permitiendo contar todas las visitas reales repetidas (incluso en modo incógnito).
 */
export function registerCatalogVisit(
  db: Firestore | null | undefined,
  businessId: string | null | undefined,
  rawChannel: string | null | undefined
): void {
  if (!db || !businessId || !rawChannel) return;

  const cleanChannel = normalizeChannelRef(rawChannel);
  if (!cleanChannel || cleanChannel.length > 40) return;

  const dedupKey = `${businessId}:${cleanChannel}`;
  const now = Date.now();

  // 1. Anti-rebote en memoria (protege StrictMode / re-render inmediato incluso sin storage)
  const lastMemTs = recentMemoryVisits.get(dedupKey) || 0;
  if (now - lastMemTs < DEBOUNCE_WINDOW_MS) {
    return;
  }

  // 2. Anti-rebote en sessionStorage (protege refresh accidental inmediato < 3s)
  const storageKey = `markix_visit_ts_${dedupKey}`;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const lastSessionTs = Number(window.sessionStorage.getItem(storageKey) || '0');
      if (lastSessionTs && now - lastSessionTs < DEBOUNCE_WINDOW_MS) {
        recentMemoryVisits.set(dedupKey, now);
        return;
      }
      window.sessionStorage.setItem(storageKey, String(now));
    }
  } catch {
    // Modo incógnito estricto o storage bloqueado: continuamos sin interrumpir
  }

  recentMemoryVisits.set(dedupKey, now);

  const trackingColRef = collection(db, `businesses/${businessId}/tracking_events`);
  const payload = {
    businessId,
    eventType: 'visit' as const,
    source: cleanChannel,
    channel: mapOperationalChannel(cleanChannel),
    invoiceId: null,
    orderId: null,
    consecutiveNumber: null,
    sellerId: null,
    sellerName: null,
    customerId: null,
    customerName: null,
    customerWhatsapp: null,
    paymentMethod: null,
    total: 0,
    createdAt: serverTimestamp(),
  };

  addDoc(trackingColRef, payload).catch((err) => {
    console.warn('[CatalogVisit] Error al registrar visita en tracking_events:', err);
  });
}
