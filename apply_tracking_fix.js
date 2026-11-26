const fs = require('fs');
const path = require('path');

const TIMESTAMP = new Date().toISOString().replace(/[:.]/g, '-');
const BACKUP_DIR = path.join(process.cwd(), '_backups', `tracking_fix_${TIMESTAMP}`);

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) fs.mkdirSync(dirPath, { recursive: true });
}

function backupFile(relPath) {
  const absPath = path.join(process.cwd(), relPath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`Archivo no encontrado para respaldar: ${relPath}`);
  }
  const content = fs.readFileSync(absPath, 'utf8');
  // 1. Respaldo .bak junto al archivo
  fs.writeFileSync(`${absPath}.bak`, content, 'utf8');
  // 2. Copia adicional en _backups/
  const archivePath = path.join(BACKUP_DIR, relPath);
  ensureDir(path.dirname(archivePath));
  fs.writeFileSync(archivePath, content, 'utf8');
  console.log(`✓ Respaldo creado: ${relPath}.bak`);
  return content;
}

function replaceExact(content, search, replacement, label) {
  if (!content.includes(search)) {
    throw new Error(`No se encontró el bloque esperado para [${label}]. Abortando sin modificar ese archivo.`);
  }
  return content.replace(search, replacement);
}

console.log('====================================================');
console.log('  INICIANDO RESPALDOS Y PARCHADO QUIRÚRGICO');
console.log('====================================================');

// ---------------------------------------------------------
// 1. ARCHIVO NUEVO: src/lib/tracking/catalog-visit.ts
// ---------------------------------------------------------
const catalogVisitPath = path.join(process.cwd(), 'src/lib/tracking/catalog-visit.ts');
ensureDir(path.dirname(catalogVisitPath));
const catalogVisitContent = `'use client';

import { addDoc, collection, serverTimestamp, type Firestore } from 'firebase/firestore';

const DEBOUNCE_WINDOW_MS = 3000;
const recentMemoryVisits = new Map<string, number>();

function normalizeChannelRef(rawRef: string): string {
  return rawRef
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .replace(/\\s+/g, '-')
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

  const dedupKey = \`\${businessId}:\${cleanChannel}\`;
  const now = Date.now();

  // 1. Anti-rebote en memoria (protege StrictMode / re-render inmediato incluso sin storage)
  const lastMemTs = recentMemoryVisits.get(dedupKey) || 0;
  if (now - lastMemTs < DEBOUNCE_WINDOW_MS) {
    return;
  }

  // 2. Anti-rebote en sessionStorage (protege refresh accidental inmediato < 3s)
  const storageKey = \`markix_visit_ts_\${dedupKey}\`;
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

  const trackingColRef = collection(db, \`businesses/\${businessId}/tracking_events\`);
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
`;
fs.writeFileSync(catalogVisitPath, catalogVisitContent, 'utf8');
console.log('✓ Archivo nuevo creado: src/lib/tracking/catalog-visit.ts');

// ---------------------------------------------------------
// 2. src/types/tracking.ts
// ---------------------------------------------------------
{
  const rel = 'src/types/tracking.ts';
  let txt = backupFile(rel);
  txt = replaceExact(
    txt,
    `export interface TrackingEvent {
  businessId: string;
  trackingId: string;
  /**
   * Identifica el origen exacto del pedido.
   * 'terminal_pos' se usa para ventas físicas procesadas por el cajero.
   */
  source: 'terminal_pos' | 'catalogo_web' | 'whatsapp_link' | 'instagram' | 'facebook' | 'google' | 'qr' | 'reservas';`,
    `export interface TrackingEvent {
  businessId: string;
  trackingId: string;
  /** Tipo de evento de rastreo (aditivo; documentos históricos sin este campo son ventas/pedidos). */
  eventType?: 'visit' | 'order' | 'pos';
  /**
   * Identifica el origen exacto del pedido o visita.
   * 'terminal_pos' se usa para ventas físicas procesadas por el cajero.
   */
  source: 'terminal_pos' | 'catalogo_web' | 'whatsapp_link' | 'instagram' | 'facebook' | 'google' | 'qr' | 'reservas' | 'landing' | 'blog' | 'directorio' | 'redes' | 'web' | (string & {});`,
    'tracking.ts interface'
  );
  fs.writeFileSync(rel, txt, 'utf8');
  console.log(`✓ Actualizado: ${rel}`);
}

// ---------------------------------------------------------
// 3. src/actions/share-cards-actions.ts
// ---------------------------------------------------------
{
  const rel = 'src/actions/share-cards-actions.ts';
  let txt = backupFile(rel);
  txt = replaceExact(
    txt,
    `  // Canales base siempre permitidos
  const BASE_CHANNELS = ["web", "whatsapp", "redes", "landing", "qr", "blog"];
  if (BASE_CHANNELS.includes(cleanRef)) return cleanRef;`,
    `  // Canales base siempre permitidos
  const BASE_CHANNELS = ["web", "whatsapp", "redes", "landing", "qr", "blog"];
  if (BASE_CHANNELS.includes(cleanRef)) return cleanRef;
  if (cleanRef === "mesa" || cleanRef.startsWith("mesa-")) return cleanRef;`,
    'share-cards-actions.ts mesa ref'
  );
  fs.writeFileSync(rel, txt, 'utf8');
  console.log(`✓ Actualizado: ${rel}`);
}

// ---------------------------------------------------------
// 4. src/app/(public)/catalog/[businessId]/page.tsx
// ---------------------------------------------------------
{
  const rel = 'src/app/(public)/catalog/[businessId]/page.tsx';
  let txt = backupFile(rel);

  txt = replaceExact(
    txt,
    `import React, { useState, useEffect, useMemo, useCallback, Suspense } from 'react';`,
    `import React, { useState, useEffect, useMemo, useCallback, useRef, Suspense } from 'react';`,
    'catalog/page.tsx react import'
  );

  txt = replaceExact(
    txt,
    `import { saveAttribution } from '@/lib/tracking/attribution';
import { validateAndResolveRef } from '@/actions/share-cards-actions';`,
    `import { saveAttribution } from '@/lib/tracking/attribution';
import { registerCatalogVisit } from '@/lib/tracking/catalog-visit';
import { validateAndResolveRef } from '@/actions/share-cards-actions';`,
    'catalog/page.tsx tracking import'
  );

  txt = replaceExact(
    txt,
    `    // Captura de origen de la URL (ej. ?ref=qr)
    const orderOrigin = useMemo(() => {
        return searchParams.get('ref') || 'web';
    }, [searchParams]);

    const isMesaChannel = orderOrigin === 'qr' || orderOrigin === 'mesa';`,
    `    // Captura de origen de la URL (ej. ?ref=qr)
    const orderOrigin = useMemo(() => {
        const raw = searchParams.get('ref');
        if (!raw) return 'web';
        const clean = raw
            .trim()
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\\u0300-\\u036f]/g, '')
            .replace(/\\s+/g, '-')
            .replace(/[^a-z0-9-]/g, '');
        return clean || 'web';
    }, [searchParams]);

    const isMesaChannel = orderOrigin === 'qr' || orderOrigin === 'mesa' || orderOrigin.startsWith('mesa-');
    const trackedVisitRef = useRef<string | null>(null);`,
    'catalog/page.tsx orderOrigin'
  );

  txt = replaceExact(
    txt,
    `    // --- PERSISTENCIA DE ATRIBUCIÓN (ADITIVO) ---
    useEffect(() => {
        const rawRef = searchParams.get('ref');
        if (rawRef) {
            const bId = pageData.resolvedBusinessId || (params as any)?.businessId;
            validateAndResolveRef(bId, rawRef)
                .then(resolved => saveAttribution(resolved))
                .catch(() => saveAttribution('web'));
        }
    }, [searchParams, pageData.resolvedBusinessId]);`,
    `    // --- PERSISTENCIA DE ATRIBUCIÓN Y REGISTRO DE VISITA (ADITIVO) ---
    useEffect(() => {
        const rawRef = searchParams.get('ref');
        if (!rawRef) return;

        const cleanLocal = rawRef
            .trim()
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\\u0300-\\u036f]/g, '')
            .replace(/\\s+/g, '-')
            .replace(/[^a-z0-9-]/g, '');

        if (!cleanLocal) return;

        const BASE_LOCAL_CHANNELS = ['web', 'whatsapp', 'redes', 'landing', 'qr', 'blog'];
        const isBaseOrMesa = BASE_LOCAL_CHANNELS.includes(cleanLocal) || cleanLocal === 'mesa' || cleanLocal.startsWith('mesa-');

        if (isBaseOrMesa) {
            saveAttribution(cleanLocal);
            if (firestore && pageData.resolvedBusinessId) {
                const visitKey = \`\${pageData.resolvedBusinessId}:\${cleanLocal}\`;
                if (trackedVisitRef.current !== visitKey) {
                    trackedVisitRef.current = visitKey;
                    registerCatalogVisit(firestore, pageData.resolvedBusinessId, cleanLocal);
                }
            }
            return;
        }

        if (!pageData.resolvedBusinessId) return;

        let cancelled = false;
        validateAndResolveRef(pageData.resolvedBusinessId, rawRef)
            .then((resolved) => {
                if (cancelled) return;
                saveAttribution(resolved);
                if (firestore && pageData.resolvedBusinessId) {
                    const visitKey = \`\${pageData.resolvedBusinessId}:\${resolved}\`;
                    if (trackedVisitRef.current !== visitKey) {
                        trackedVisitRef.current = visitKey;
                        registerCatalogVisit(firestore, pageData.resolvedBusinessId, resolved);
                    }
                }
            })
            .catch(() => {
                // No sobrescribir atribución válida ni registrar visita inválida ante fallo de red
            });

        return () => {
            cancelled = true;
        };
    }, [searchParams, pageData.resolvedBusinessId, firestore]);`,
    'catalog/page.tsx attribution + visit effect'
  );

  fs.writeFileSync(rel, txt, 'utf8');
  console.log(`✓ Actualizado: ${rel}`);
}

// ---------------------------------------------------------
// 5. src/components/catalogo/purchase-modal.tsx
// ---------------------------------------------------------
{
  const rel = 'src/components/catalogo/purchase-modal.tsx';
  let txt = backupFile(rel);
  txt = replaceExact(
    txt,
    `        // Recuperar atribución persistida (ADITIVO)
        const finalOrigin = getAttribution();`,
    `        // Priorizar origen explícito de la URL (?ref=...) sobre localStorage (soporta incógnito y evita carreras)
        const cleanPropOrigin = (origin || '').toLowerCase().trim().replace(/[^a-z0-9-]/g, '');
        const finalOrigin = (cleanPropOrigin && cleanPropOrigin !== 'web') ? cleanPropOrigin : getAttribution();`,
    'purchase-modal.tsx finalOrigin'
  );
  fs.writeFileSync(rel, txt, 'utf8');
  console.log(`✓ Actualizado: ${rel}`);
}

// ---------------------------------------------------------
// 6. firestore.rules (y src/firestore.rules si tiene el mismo bloque)
// ---------------------------------------------------------
for (const rel of ['firestore.rules', 'src/firestore.rules']) {
  if (!fs.existsSync(rel)) continue;
  let txt = backupFile(rel);
  const oldBlock = `      // Bloque aditivo para rastreo de eventos
      match /tracking_events/{eventId} {
        allow read, write: if isSuperAdmin() || isBusinessMember(businessId);
      }`;
  if (txt.includes(oldBlock)) {
    txt = txt.replace(
      oldBlock,
      `      // Bloque aditivo para rastreo de eventos (lectura/edición privada; creación pública validada)
      match /tracking_events/{eventId} {
        allow read, update, delete: if isSuperAdmin() || isBusinessMember(businessId);
        allow create: if isSuperAdmin() || isBusinessMember(businessId) || (
          request.resource.data.businessId == businessId &&
          request.resource.data.source is string &&
          request.resource.data.channel is string
        );
      }`
    );
    fs.writeFileSync(rel, txt, 'utf8');
    console.log(`✓ Actualizado: ${rel}`);
  } else {
    console.log(`- Aviso: ${rel} no contenía el bloque exacto, se omitió.`);
  }
}

// ---------------------------------------------------------
// 7. src/services/billing/tracking-query-service.ts
// ---------------------------------------------------------
{
  const rel = 'src/services/billing/tracking-query-service.ts';
  let txt = backupFile(rel);

  txt = replaceExact(
    txt,
    `    if (filters.limit) {
      constraints.push(limit(filters.limit));
    }
    if (filters.lastDoc) {
      constraints.push(startAfter(filters.lastDoc));
    }

    const q = query(colRef, ...constraints);
    const snapshot = await getDocs(q);
    
    return {
      events: snapshot.docs.map(doc => ({ ...doc.data(), trackingId: doc.id } as TrackingEvent)),
      lastDoc: snapshot.docs[snapshot.docs.length - 1]
    };`,
    `    if (filters.limit) {
      constraints.push(limit(Math.max(filters.limit * 5, 500)));
    }
    if (filters.lastDoc) {
      constraints.push(startAfter(filters.lastDoc));
    }

    const q = query(colRef, ...constraints);
    const snapshot = await getDocs(q);
    
    const saleDocs = snapshot.docs.filter(d => d.data()?.eventType !== 'visit');
    const slicedDocs = filters.limit ? saleDocs.slice(0, filters.limit) : saleDocs;

    return {
      events: slicedDocs.map(doc => ({ ...doc.data(), trackingId: doc.id } as TrackingEvent)),
      lastDoc: slicedDocs[slicedDocs.length - 1]
    };`,
    'tracking-query-service.ts getTrackingEvents'
  );

  txt = replaceExact(
    txt,
    `    const snapshot = await getDocs(q);
    const events = snapshot.docs.map(doc => doc.data() as TrackingEvent);`,
    `    const snapshot = await getDocs(q);
    const events = snapshot.docs
      .map(doc => doc.data() as TrackingEvent)
      .filter(event => event.eventType !== 'visit');`,
    'tracking-query-service.ts getChannelShare'
  );

  fs.writeFileSync(rel, txt, 'utf8');
  console.log(`✓ Actualizado: ${rel}`);
}

// ---------------------------------------------------------
// 8. src/app/(dashboard)/dashboard/medicion/pedidos-por-canal/page.tsx
// ---------------------------------------------------------
{
  const rel = 'src/app/(dashboard)/dashboard/medicion/pedidos-por-canal/page.tsx';
  let txt = backupFile(rel);

  // Asegurar que query y where estén importados desde firebase/firestore
  const firestoreImportMatch = txt.match(/import\s*\{([^}]+)\}\s*from\s*['"]firebase\/firestore['"];/);
  if (!firestoreImportMatch) {
    throw new Error('No se encontró import de firebase/firestore en pedidos-por-canal/page.tsx');
  }
  const existingImports = firestoreImportMatch[1];
  const needed = ['query', 'where'].filter(sym => !new RegExp(`\\b${sym}\\b`).test(existingImports));
  if (needed.length > 0) {
    txt = txt.replace(
      firestoreImportMatch[0],
      `import { ${existingImports.trim()}, ${needed.join(', ')} } from 'firebase/firestore';`
    );
  }

  // Suscripción reactiva a visitas del catálogo
  txt = replaceExact(
    txt,
    `  const { data: rawRealtimeCards } = useCollection<ShareCard>(shareCardsQuery);
  const activeCustomCards = useMemo(() => rawRealtimeCards || [], [rawRealtimeCards]);`,
    `  const { data: rawRealtimeCards } = useCollection<ShareCard>(shareCardsQuery);
  const activeCustomCards = useMemo(() => rawRealtimeCards || [], [rawRealtimeCards]);

  // Suscripción reactiva en tiempo real a visitas del catálogo (?ref=...)
  const catalogVisitsQuery = useMemoFirebase(() => {
    if (!user || !firestore) return null;
    return query(
      collection(firestore, \`businesses/\${user.uid}/tracking_events\`),
      where('eventType', '==', 'visit')
    );
  }, [user, firestore]);
  const { data: catalogVisits } = useCollection<TrackingEvent>(catalogVisitsQuery);`,
    'pedidos-por-canal catalogVisitsQuery'
  );

  // Integrar visitCounts en marketingStats sin alterar la lógica ni los valores de ped. (allOrders)
  txt = replaceExact(
    txt,
    `    const channelDisplayNames: Record<string, string> = { ...baseChannelNames };

    // 2. Incorporar tarjetas personalizadas activas con 0 ped. iniciales`,
    `    const visitCounts: Record<string, number> = {
      import_manual: 0,
      web: 0,
      whatsapp: 0,
      landing: 0,
      redes: 0,
      qr: 0,
      blog: 0,
      directorio: 0
    };

    const channelDisplayNames: Record<string, string> = { ...baseChannelNames };

    // 2. Incorporar tarjetas personalizadas activas con 0 ped. iniciales`,
    'pedidos-por-canal visitCounts init'
  );

  txt = replaceExact(
    txt,
    `    // 4. Transformar a lista de métricas asignando color único por canal
    const list = Object.entries(counts)
      .map(([key, count], index) => {
        const color = COLORS[index % COLORS.length];
        return {
          id: key,
          name: channelDisplayNames[key] || key.toUpperCase().replace('_', ' '),
          count,
          percentage: total > 0 ? (count / total) * 100 : 0,
          color
        };
      })
      .sort((a, b) => b.count - a.count);

    return list;
  }, [allOrders, activeCustomCards]);`,
    `    // 3b. Contabilizar visitas detectadas por tracking (?ref=...) sin alterar pedidos reales
    if (catalogVisits && catalogVisits.length > 0) {
      catalogVisits.forEach(v => {
        const rawSource = (v.source || 'web').toLowerCase().trim();
        const resolved = resolveChannelInfo(rawSource, activeCustomCards);
        const targetKey = counts.hasOwnProperty(rawSource)
          ? rawSource
          : (counts.hasOwnProperty(resolved.key) ? resolved.key : rawSource);

        if (!counts.hasOwnProperty(targetKey)) {
          counts[targetKey] = 0;
          channelDisplayNames[targetKey] = resolved.label;
        }
        visitCounts[targetKey] = (visitCounts[targetKey] || 0) + 1;
      });
    }

    // 4. Transformar a lista de métricas asignando color único por canal
    const list = Object.entries(counts)
      .map(([key, count], index) => {
        const visits = visitCounts[key] || 0;
        const conversion = visits > 0 ? (count / visits) * 100 : 0;
        const color = COLORS[index % COLORS.length];
        return {
          id: key,
          name: channelDisplayNames[key] || key.toUpperCase().replace('_', ' '),
          count,
          visits,
          conversion,
          percentage: total > 0 ? (count / total) * 100 : 0,
          color
        };
      })
      .sort((a, b) => (b.count - a.count) || (b.visits - a.visits));

    return list;
  }, [allOrders, activeCustomCards, catalogVisits]);`,
    'pedidos-por-canal marketingStats'
  );

  // Export Excel & PDF aditivo
  txt = replaceExact(
    txt,
    `      // Hoja 2: Marketing y Tráfico (Leads)
      const wsMarketing = XLSX.utils.json_to_sheet(marketingStats.map(s => ({
        'Origen de Tráfico': s.name,
        'Pedidos Iniciados (#)': s.count,
        'Cuota de Interés (%)': \`\${s.percentage.toFixed(1)}%\`
      })));`,
    `      // Hoja 2: Marketing y Tráfico (Leads)
      const wsMarketing = XLSX.utils.json_to_sheet(marketingStats.map(s => ({
        'Origen de Tráfico': s.name,
        'Visitas (#)': s.visits,
        'Pedidos Iniciados (#)': s.count,
        'Conversión (%)': s.visits > 0 ? \`\${s.conversion.toFixed(1)}%\` : '0.0%',
        'Cuota de Interés (%)': \`\${s.percentage.toFixed(1)}%\`
      })));`,
    'pedidos-por-canal excel export'
  );

  txt = replaceExact(
    txt,
    `        head: [['Origen del Tráfico', 'Pedidos Iniciados', 'Cuota de Interés (%)']],
        body: marketingStats.map(s => [s.name, s.count, \`\${s.percentage.toFixed(1)}%\`]),`,
    `        head: [['Origen del Tráfico', 'Visitas', 'Pedidos Iniciados', 'Cuota de Interés (%)']],
        body: marketingStats.map(s => [s.name, s.visits, s.count, \`\${s.percentage.toFixed(1)}%\`]),`,
    'pedidos-por-canal pdf export'
  );

  // Gráfico y lista de "Pedidos por Canal (Marketing)"
  txt = replaceExact(
    txt,
    `                <div className="h-full">
                    {loadingOrders ? <Loader2 className="animate-spin mx-auto mt-20" /> : marketingStats.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie data={marketingStats.filter(s => s.count > 0)} cx="50%" cy="50%" innerRadius={50} outerRadius={80} dataKey="count" nameKey="name">
                                    {marketingStats.filter(s => s.count > 0).map((item) => <Cell key={item.id} fill={item.color} />)}
                                </Pie>
                                <ChartTooltip />
                            </PieChart>
                        </ResponsiveContainer>
                    ) : <div className="h-full flex items-center justify-center opacity-10"><Zap size={64} /></div>}
                </div>`,
    `                <div className="h-full">
                    {loadingOrders ? <Loader2 className="animate-spin mx-auto mt-20" /> : marketingStats.some(s => s.count > 0 || s.visits > 0) ? (
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={marketingStats.filter(s => s.count > 0)}
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={marketingStats.some(s => s.visits > 0) ? 40 : 50}
                                    outerRadius={marketingStats.some(s => s.visits > 0) ? 62 : 80}
                                    dataKey="count"
                                    nameKey="name"
                                >
                                    {marketingStats.filter(s => s.count > 0).map((item) => <Cell key={\`ped-\${item.id}\`} fill={item.color} />)}
                                </Pie>
                                {marketingStats.some(s => s.visits > 0) && (
                                    <Pie
                                        data={marketingStats.filter(s => s.visits > 0)}
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={67}
                                        outerRadius={84}
                                        dataKey="visits"
                                        nameKey="name"
                                        opacity={0.78}
                                    >
                                        {marketingStats.filter(s => s.visits > 0).map((item) => <Cell key={\`vis-\${item.id}\`} fill={item.color} />)}
                                    </Pie>
                                )}
                                <ChartTooltip
                                    content={({ active, payload }) => {
                                        if (!active || !payload || !payload.length) return null;
                                        const item = payload[0]?.payload as { name: string; visits: number; count: number; conversion: number; color: string } | undefined;
                                        if (!item) return null;
                                        return (
                                            <div className="rounded-lg border bg-white px-3 py-2 text-xs shadow-md">
                                                <div className="font-black flex items-center gap-1.5 mb-1">
                                                    <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: item.color }} />
                                                    <span>{item.name}</span>
                                                </div>
                                                <div className="text-slate-700 font-semibold">
                                                    {item.visits} visitas · {item.count} ped.
                                                    {item.visits > 0 ? \` (\${Math.round(item.conversion)}%)\` : ''}
                                                </div>
                                            </div>
                                        );
                                    }}
                                />
                            </PieChart>
                        </ResponsiveContainer>
                    ) : <div className="h-full flex items-center justify-center opacity-10"><Zap size={64} /></div>}
                </div>`,
    'pedidos-por-canal PieChart'
  );

  txt = replaceExact(
    txt,
    `                        {marketingStats.map((s, i) => (
                            <div key={i} className="flex justify-between items-center text-xs">
                                <span className="font-bold flex items-center gap-1.5">
                                    <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: s.color }} />
                                    {s.name}
                                </span>
                                <span className="font-black text-slate-700">{s.count} ped.</span>
                            </div>
                        ))}`,
    `                        {marketingStats.map((s, i) => (
                            <div key={s.id || i} className="flex justify-between items-center text-xs gap-2">
                                <span className="font-bold flex items-center gap-1.5 min-w-0">
                                    <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: s.color }} />
                                    <span className="truncate">{s.name}</span>
                                </span>
                                <span className="font-black text-slate-700 whitespace-nowrap flex items-center gap-1">
                                    <span className="text-primary">{s.visits} vis.</span>
                                    <span className="text-muted-foreground">·</span>
                                    <span>{s.count} ped.</span>
                                    {s.visits > 0 && (
                                        <span className="text-[10px] font-semibold text-muted-foreground">
                                            ({Math.round(s.conversion)}%)
                                        </span>
                                    )}
                                </span>
                            </div>
                        ))}`,
    'pedidos-por-canal list'
  );

  fs.writeFileSync(rel, txt, 'utf8');
  console.log(`✓ Actualizado: ${rel}`);
}

console.log('\n====================================================');
console.log('  PARCHADO COMPLETADO CON ÉXITO');
console.log(`  Copia de seguridad guardada en: ${BACKUP_DIR}`);
console.log('====================================================');
