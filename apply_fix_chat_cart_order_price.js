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

// 1. ARCHIVO NUEVO: src/services/chat-order-service.ts
const chatOrderServiceCode = `'use client';

import { collection, doc, type Firestore } from 'firebase/firestore';
import { setDocumentNonBlocking } from '@/firebase';
import { normalizePhoneNumber } from '@/lib/utils';
import { getAttribution } from '@/lib/tracking/attribution';
import { registerPublicOrderTracking } from '@/services/billing/tracking-service';
import { sendOrderConfirmation } from '@/actions/order-notifications';
import { couponService } from '@/services/coupon-service';
import {
  calcularTarifaServicio,
  calcularPrecioCliente,
  type PricingContext,
  type CanalPedido,
} from '@/constants/pricingPlans';
import type { CartItem } from '@/models/cart';
import type { Coupon } from '@/models/coupon';
import type { LandingHeaderConfigData } from '@/models/landing-page';
import type { Order, OrderItem, OrderStatus, TipoEntrega } from '@/models/order';

export interface CreateChatOrderParams {
  firestore: Firestore;
  businessId: string;
  cartItems: CartItem[];
  customerName?: string;
  customerPhone?: string;
  tipoEntrega?: TipoEntrega;
  customerAddress?: string;
  paymentMethod?: string;
  notes?: string;
  businessInfo?: LandingHeaderConfigData['businessInfo'] | null;
  planContext?: PricingContext;
  origin?: string;
  appliedCoupon?: Coupon | null;
}

export type CreateChatOrderResult =
  | { success: true; orderId: string; total: number; orderData: Order }
  | { success: false; reason: 'empty_cart' | 'missing_fields' | 'write_error'; missingFields?: string[]; message: string };

export async function createChatOrder(params: CreateChatOrderParams): Promise<CreateChatOrderResult> {
  const {
    firestore,
    businessId,
    cartItems,
    customerName,
    customerPhone,
    tipoEntrega,
    customerAddress,
    paymentMethod,
    notes,
    businessInfo,
    planContext,
    origin = 'web',
    appliedCoupon = null,
  } = params;

  if (!firestore || !businessId) {
    return {
      success: false,
      reason: 'write_error',
      message: 'No hay conexión disponible con el sistema de pedidos.',
    };
  }

  if (!cartItems || cartItems.length === 0) {
    return {
      success: false,
      reason: 'empty_cart',
      message: 'Tu carrito está vacío. Agrega al menos un producto antes de finalizar el pedido.',
    };
  }

  const cleanName = (customerName || '').trim();
  const cleanPhone = (customerPhone || '').trim();
  const phoneDigits = cleanPhone.replace(/\\D/g, '');
  const cleanAddress = (customerAddress || '').trim();
  const deliveryType: TipoEntrega | null =
    tipoEntrega === 'recoger_en_tienda'
      ? 'recoger_en_tienda'
      : tipoEntrega === 'domicilio'
      ? 'domicilio'
      : null;

  const missingFields: string[] = [];
  if (cleanName.length < 2) missingFields.push('nombre completo');
  if (phoneDigits.length < 7) missingFields.push('teléfono / WhatsApp válido');
  if (!deliveryType) {
    missingFields.push('tipo de entrega (domicilio o recoger en tienda)');
  } else if (deliveryType === 'domicilio' && cleanAddress.length < 3) {
    missingFields.push('dirección de entrega');
  }

  if (missingFields.length > 0) {
    return {
      success: false,
      reason: 'missing_fields',
      missingFields,
      message: \`Para finalizar tu pedido aún necesito que me confirmes: \${missingFields.join(', ')}.\`,
    };
  }

  try {
    const confirmedDeliveryType = deliveryType as TipoEntrega;
    const channel: CanalPedido =
      confirmedDeliveryType === 'recoger_en_tienda' || origin === 'qr' || origin === 'mesa'
        ? 'mesa'
        : 'domicilio';

    const packagingTotal = cartItems.reduce((sum, item) => sum + ((item.packagingCost ?? 0) * item.quantity), 0);

    const subtotalProducts = cartItems.reduce((sum, item) => {
      const unitPrice =
        planContext?.planType === 'hibrido' && item.basePrice
          ? item.appliedPromotion?.discountedPrice ?? item.basePrice
          : item.appliedPromotion?.discountedPrice ?? item.price;
      return sum + unitPrice * item.quantity;
    }, 0);

    let finalDiscountAmount = 0;
    let discountLabel = '';
    if (appliedCoupon) {
      finalDiscountAmount =
        appliedCoupon.tipo === 'porcentaje'
          ? subtotalProducts * (appliedCoupon.valor / 100)
          : Math.min(appliedCoupon.valor, subtotalProducts);
      if (finalDiscountAmount > 0) {
        discountLabel = \`Cupón (\${appliedCoupon.codigo})\`;
      }
    }

    const serviceFee = cartItems.reduce((acc, item) => {
      const basePrice = item.basePrice ?? item.price;
      const fee = calcularTarifaServicio(basePrice, planContext, channel);
      return acc + fee * item.quantity;
    }, 0);

    const subtotalBeforeVat = subtotalProducts - finalDiscountAmount + packagingTotal;
    const vatRate = businessInfo?.vatRate ?? 0;
    const vatAmount = subtotalBeforeVat * (vatRate / 100);
    const deliveryFee = confirmedDeliveryType === 'domicilio' ? (businessInfo?.deliveryFee ?? 0) : 0;
    const total = subtotalBeforeVat + vatAmount + deliveryFee + serviceFee;

    const ordersCollectionRef = collection(firestore, \`businesses/\${businessId}/orders\`);
    const newOrderRef = doc(ordersCollectionRef);
    const orderId = newOrderRef.id;
    const now = new Date().toISOString();

    const orderItems: OrderItem[] = cartItems.map((item) => {
      const basePrice = item.basePrice ?? item.price;
      const itemUnitPrice =
        item.appliedPromotion?.discountedPrice ??
        (planContext ? calcularPrecioCliente(basePrice, planContext, channel) : item.price);
      return {
        productId: item.id,
        productName: item.name,
        quantity: item.quantity,
        unitPrice: itemUnitPrice,
        subtotal: itemUnitPrice * item.quantity,
        appliedPromotion: item.appliedPromotion || undefined,
      };
    });

    const cleanPropOrigin = (origin || '').toLowerCase().trim().replace(/[^a-z0-9-]/g, '');
    const finalOrigin = cleanPropOrigin && cleanPropOrigin !== 'web' ? cleanPropOrigin : getAttribution();

    const orderData: Order = {
      id: orderId,
      businessId,
      customerName: cleanName,
      customerEmail: '',
      customerPhone: cleanPhone,
      customerPhoneNormalized: normalizePhoneNumber(cleanPhone),
      customerAddress: confirmedDeliveryType === 'domicilio' ? cleanAddress : 'Recogida en tienda',
      items: orderItems,
      subtotal: subtotalProducts,
      discountAmount: finalDiscountAmount,
      discountLabel,
      packagingCost: packagingTotal,
      deliveryFee,
      serviceFee,
      channel,
      vatAmount,
      total,
      paymentMethod: (paymentMethod || '').trim() || 'pagoContraEntrega',
      orderDate: now,
      orderStatus: 'Pendiente' as OrderStatus,
      tipoEntrega: confirmedDeliveryType,
      origin: finalOrigin,
      ...(notes ? { notes } : {}),
    };

    const cleanOrderData = JSON.parse(JSON.stringify(orderData));
    await setDocumentNonBlocking(newOrderRef, cleanOrderData);

    if (appliedCoupon?.id) {
      couponService.incrementUsage(appliedCoupon.id).catch((e) => console.error('[Coupon] Error:', e));
    }
    registerPublicOrderTracking(firestore, businessId, orderData);
    sendOrderConfirmation({ businessId, orderId }).catch((e) => console.error(e?.message || e));

    return { success: true, orderId, total, orderData };
  } catch (error: any) {
    return {
      success: false,
      reason: 'write_error',
      message: error?.message || 'Ocurrió un error al registrar el pedido en la base de datos.',
    };
  }
}
`;

const filesToWrite = [];

// 2. src/models/public-menu-chatbot.ts
{
  const file = 'src/models/public-menu-chatbot.ts';
  ensureBackup(file);
  const updated = replaceExact(file, [
    {
      label: 'Agregar channel y cartItems opcionales a PublicMenuChatbotInputSchema',
      find: `  history: z.array(z.object({
    role: z.string(),
    content: z.string(),
  })).optional().describe('Historial reciente de la conversación'),
});`,
      replace: `  history: z.array(z.object({
    role: z.string(),
    content: z.string(),
  })).optional().describe('Historial reciente de la conversación'),
  channel: z.enum(['domicilio', 'mesa']).optional().describe('Canal actual del catálogo para calcular precio final'),
  cartItems: z.array(z.object({
    productId: z.string(),
    name: z.string(),
    quantity: z.number(),
    unitPrice: z.number(),
  })).optional().describe('Estado real actual del carrito en la UI'),
});`
    },
    {
      label: 'Agregar cartAction y orderAction opcionales a PublicMenuChatbotOutputSchema',
      find: `  suggestion: z.object({
    suggestedProductId: z.string(),
    suggestionType: z.enum(['cross-sell', 'upsell', 'bundle']),
    reason: z.string(),
    ruleId: z.string(),
  }).optional().describe('Sugerencia válida proveniente exclusivamente de una regla activa'),
});`,
      replace: `  suggestion: z.object({
    suggestedProductId: z.string(),
    suggestionType: z.enum(['cross-sell', 'upsell', 'bundle']),
    reason: z.string(),
    ruleId: z.string(),
  }).optional().describe('Sugerencia válida proveniente exclusivamente de una regla activa'),
  cartAction: z.object({
    type: z.enum(['add']),
    productId: z.string(),
    quantity: z.number(),
  }).optional().describe('Acción real solicitada para agregar producto al carrito'),
  orderAction: z.object({
    type: z.enum(['create_order']),
    customerName: z.string().optional(),
    customerPhone: z.string().optional(),
    tipoEntrega: z.enum(['domicilio', 'recoger_en_tienda']).optional(),
    customerAddress: z.string().optional(),
    paymentMethod: z.string().optional(),
    notes: z.string().optional(),
  }).optional().describe('Acción real solicitada para crear pedido'),
});`
    }
  ]);
  filesToWrite.push({ file, updated });
}

// 3. src/ai/flows/public-menu-chatbot-flow.ts
{
  const file = 'src/ai/flows/public-menu-chatbot-flow.ts';
  ensureBackup(file);
  const updated = replaceExact(file, [
    {
      label: 'Importar calcularPrecioCliente y HybridPlan en public-menu-chatbot-flow.ts',
      find: `import type { Promotion } from '@/models/promotion';
import { getSuggestion } from './suggestion-flow';`,
      replace: `import type { Promotion } from '@/models/promotion';
import type { HybridPlan } from '@/models/hybrid-plan';
import { calcularPrecioCliente, DEFAULT_SERVICE_FEE_RATE, type PricingContext } from '@/constants/pricingPlans';
import { getSuggestion } from './suggestion-flow';`
    },
    {
      label: 'Leer productos reales, hybrid_plans y formatear catálogo con precio final de catálogo (Servicio Markix incl.) y estado real del carrito',
      find: `      const [businessSnap, catalogSnap, servicesSnap, couponsSnap, promosSnap] = await Promise.all([
          db.collection('businesses').doc(businessId).get(),
          db.collection(\`businesses/\${businessId}/publicData\`).doc('catalog').get(),
          db.collection(\`businesses/\${businessId}/bookingServices\`).where('isActive', '==', true).get(),
          db.collection('cupones').where('businessId', '==', businessId).where('activo', '==', true).get(),
          db.collection('promotions').where('companyId', '==', businessId).where('isActive', '==', true).get()
      ]);

      const bData = businessSnap.data();
      const products = catalogSnap.data()?.products || [];
      const services = servicesSnap.docs.map(doc => ({ ...doc.data(), id: doc.id } as BookingService));
      
      const coupons = couponsSnap.docs.map(doc => ({ ...doc.data(), id: doc.id } as Coupon))
        .filter(c => c.fechaVencimiento >= todayISO);
      
      const promos = promosSnap.docs.map(doc => ({ ...doc.data(), id: doc.id } as Promotion))
        .filter(p => p.validUntil >= todayISO);

      const formattedCatalog = products.map((p: any) => \`- \${p.name} (ID: \${p.id}): $\${p.price}\`).join('\\n');`,
      replace: `      const [businessSnap, catalogSnap, productsSubSnap, hybridPlansSnap, servicesSnap, couponsSnap, promosSnap] = await Promise.all([
          db.collection('businesses').doc(businessId).get(),
          db.collection(\`businesses/\${businessId}/publicData\`).doc('catalog').get(),
          db.collection(\`businesses/\${businessId}/products\`).get(),
          db.collection('hybrid_plans').get(),
          db.collection(\`businesses/\${businessId}/bookingServices\`).where('isActive', '==', true).get(),
          db.collection('cupones').where('businessId', '==', businessId).where('activo', '==', true).get(),
          db.collection('promotions').where('companyId', '==', businessId).where('isActive', '==', true).get()
      ]);

      const bData = businessSnap.data();
      const subcollectionProducts = productsSubSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const products = subcollectionProducts.length > 0 ? subcollectionProducts : (catalogSnap.data()?.products || []);
      const services = servicesSnap.docs.map(doc => ({ ...doc.data(), id: doc.id } as BookingService));
      
      const coupons = couponsSnap.docs.map(doc => ({ ...doc.data(), id: doc.id } as Coupon))
        .filter(c => c.fechaVencimiento >= todayISO);
      
      const promos = promosSnap.docs.map(doc => ({ ...doc.data(), id: doc.id } as Promotion))
        .filter(p => p.validUntil >= todayISO);

      const hybridPlansList = hybridPlansSnap.docs.map(d => ({ ...d.data(), id: d.id } as HybridPlan));
      const planKey = String(bData?.planName || '').toLowerCase().trim();
      const matchedPlan = hybridPlansList.find(p =>
        (p.id && p.id.toLowerCase() === planKey) ||
        (p.name && p.name.toLowerCase().trim() === planKey) ||
        (p.slug && p.slug.toLowerCase().trim() === planKey)
      ) || null;
      const activeCanal = input.channel === 'mesa' ? 'mesa' : 'domicilio';
      const pricingContext: PricingContext = {
        planType: bData?.planType || (matchedPlan ? 'hibrido' : 'fijo'),
        planName: bData?.planName || matchedPlan?.name,
        planSlug: (bData as any)?.planSlug || matchedPlan?.slug,
        comisionRate: matchedPlan?.pricePerOrder,
        tableCommissionRate: matchedPlan?.tableCommissionRate,
        serviceFeeRate: (bData as any)?.serviceFeeRate ?? matchedPlan?.pricePerOrder ?? DEFAULT_SERVICE_FEE_RATE,
        channel: activeCanal,
      };

      const getFinalClientPrice = (p: any): number => {
        const clientPrice = calcularPrecioCliente(p.basePrice ?? p.price, pricingContext, activeCanal);
        const applicablePromo = promos.find(pr =>
          pr.isActive &&
          (pr.type === 'percentage' || pr.type === 'fixed') &&
          (
            pr.applicableTo === 'all_catalog' ||
            (pr.applicableTo === 'specific_item' && pr.itemId === p.id) ||
            (pr.applicableTo === 'category' && (pr.categoryName || '').trim().toLowerCase() === String(p.category || '').trim().toLowerCase())
          )
        );
        if (!applicablePromo) return clientPrice;
        if (applicablePromo.type === 'percentage') return Math.round(clientPrice * (1 - applicablePromo.discountValue / 100));
        if (applicablePromo.type === 'fixed') return Math.round(Math.max(0, clientPrice - applicablePromo.discountValue));
        return clientPrice;
      };

      const formatPriceCOP = (val: number) =>
        new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(val);

      const formattedCatalog = products.map((p: any) => {
        const finalPrice = getFinalClientPrice(p);
        const feeNote = pricingContext.planType === 'hibrido' ? ' (Servicio Markix incl.)' : '';
        return \`- \${p.name} (ID: \${p.id}): \${formatPriceCOP(finalPrice)}\${feeNote}\`;
      }).join('\\n');

      const formattedCart = (input.cartItems && input.cartItems.length > 0)
        ? input.cartItems.map(item => \`- \${item.quantity} x \${item.name} (ID: \${item.productId}): \${formatPriceCOP(item.unitPrice)} c/u\`).join('\\n')
        : 'El carrito está VACÍO.';`
    },
    {
      label: 'Inyectar carrito real y Regla de Oro en systemPrompt',
      find: `CATÁLOGO DE PRODUCTOS:
\${formattedCatalog}

CUPONES DE DESCUENTO ACTIVOS (Solo estos son reales):`,
      replace: `CATÁLOGO DE PRODUCTOS (Precios finales reales que ve el cliente):
\${formattedCatalog}

ESTADO ACTUAL DEL CARRITO REAL DEL CLIENTE:
\${formattedCart}

CUPONES DE DESCUENTO ACTIVOS (Solo estos son reales):`
    },
    {
      label: 'Agregar instrucciones de acciones reales y regla estricta anti-alucinación en systemPrompt',
      find: `8. SUGERENCIAS DE PRODUCTOS: No sugieras productos adicionales ni emitas campos de sugerencia. Solo puedes ofrecer una sugerencia si el sistema te entrega explícitamente una sugerencia válida proveniente de una regla activa.\`;`,
      replace: `8. SUGERENCIAS DE PRODUCTOS: No sugieras productos adicionales ni emitas campos de sugerencia. Solo puedes ofrecer una sugerencia si el sistema te entrega explícitamente una sugerencia válida proveniente de una regla activa.
9. CARRITO Y PEDIDOS DE PRODUCTOS (ACCIÓN REAL OBLIGATORIA):
   - Si el cliente pide, solicita o quiere agregar un producto del catálogo al pedido/carrito (ej. "hazme un pedido de...", "agrega...", "quiero..."), emite siempre al final:
     [ADD_TO_CART: {"productId":"ID_DEL_PRODUCTO","quantity":1}]
   - Si el cliente quiere finalizar/confirmar el pedido (o proporciona sus datos para completarlo), emite al final:
     [CREATE_ORDER: {"customerName":"...","customerPhone":"...","tipoEntrega":"domicilio|recoger_en_tienda","customerAddress":"...","paymentMethod":"..."}]
     (Deja vacío "" cualquier dato que el cliente NO haya dado; NUNCA inventes datos ni asumas valores).
   - Nunca afirmes haber agregado al carrito, registrado o finalizado un pedido sin que el sistema te confirme el éxito de esa acción. Si faltan datos (nombre, teléfono, entrega), pídelos antes de finalizar. No inventes estados.\`;`
    },
    {
      label: 'Extraer cartAction / orderAction, blindar contra afirmaciones falsas y devolverlos',
      find: `      let suggestion: PublicMenuChatbotOutput['suggestion'] = undefined;
      if (detectedProductId) {
        try {
          const ruleSuggestion = await getSuggestion({ businessId, productId: detectedProductId });
          if (
            ruleSuggestion &&
            ruleSuggestion.ruleId &&
            ruleSuggestion.suggestionType !== 'none' &&
            ruleSuggestion.suggestedProduct &&
            typeof ruleSuggestion.suggestedProduct.id === 'string' &&
            ruleSuggestion.suggestedProduct.id.trim().length > 0 &&
            typeof ruleSuggestion.suggestedProduct.name === 'string' &&
            ruleSuggestion.suggestedProduct.name.trim().length > 0 &&
            typeof ruleSuggestion.suggestedProduct.price === 'number' &&
            Number.isFinite(ruleSuggestion.suggestedProduct.price) &&
            ruleSuggestion.suggestedProduct.price > 0
          ) {
            suggestion = {
              suggestedProductId: ruleSuggestion.suggestedProduct.id,
              suggestionType: ruleSuggestion.suggestionType,
              reason: ruleSuggestion.reason || \`Combo recomendado con \${ruleSuggestion.suggestedProduct.name}\`,
              ruleId: ruleSuggestion.ruleId,
            };
          }
        } catch (e) {}
      }

      return {
        answer: rawAnswer,
        source: 'ai_generated',
        detectedProductId,
        detectedCouponCode,
        ...(suggestion ? { suggestion } : {}),
      };`,
      replace: `      // Detección de Agregar al Carrito
      const addToCartRegex = /\\[ADD_TO_CART:\\s*(\\{[\\s\\S]*?\\})\\s*\\]/i;
      const addToCartMatch = rawAnswer.match(addToCartRegex);
      let cartAction: PublicMenuChatbotOutput['cartAction'] = undefined;
      if (addToCartMatch && addToCartMatch[1]) {
        try {
          const parsed = JSON.parse(addToCartMatch[1]);
          if (parsed.productId) {
            cartAction = {
              type: 'add',
              productId: String(parsed.productId).trim(),
              quantity: Math.max(1, Math.floor(Number(parsed.quantity) || 1)),
            };
          }
          rawAnswer = rawAnswer.replace(new RegExp(addToCartRegex.source, 'gi'), '').trim();
        } catch (e) {}
      }

      // Red de seguridad: si expresó intención de pedir/agregar un producto detectado y el LLM omitió [ADD_TO_CART]
      const wantsOrderOrAdd = /\\b(hazme un pedido|hacer un pedido|quiero pedir|agrega|agregar|añade|añadir|comprar|dame|llevo|pedir)\\b/i.test(lowQuestion);
      if (!cartAction && detectedProductId && wantsOrderOrAdd) {
        cartAction = { type: 'add', productId: detectedProductId, quantity: 1 };
      }

      // Detección de Finalizar/Crear Pedido
      const createOrderRegex = /\\[CREATE_ORDER:\\s*(\\{[\\s\\S]*?\\})\\s*\\]/i;
      const createOrderMatch = rawAnswer.match(createOrderRegex);
      let orderAction: PublicMenuChatbotOutput['orderAction'] = undefined;
      if (createOrderMatch && createOrderMatch[1]) {
        try {
          const parsed = JSON.parse(createOrderMatch[1]);
          orderAction = {
            type: 'create_order',
            customerName: parsed.customerName ? String(parsed.customerName).trim() : undefined,
            customerPhone: parsed.customerPhone ? String(parsed.customerPhone).trim() : undefined,
            tipoEntrega: (parsed.tipoEntrega === 'domicilio' || parsed.tipoEntrega === 'recoger_en_tienda')
              ? parsed.tipoEntrega
              : undefined,
            customerAddress: parsed.customerAddress ? String(parsed.customerAddress).trim() : undefined,
            paymentMethod: parsed.paymentMethod ? String(parsed.paymentMethod).trim() : undefined,
            notes: parsed.notes ? String(parsed.notes).trim() : undefined,
          };
          rawAnswer = rawAnswer.replace(new RegExp(createOrderRegex.source, 'gi'), '').trim();
        } catch (e) {}
      }

      // Red de seguridad: si el usuario pidió explícitamente finalizar el pedido
      const wantsToFinalize = /\\b(finalizar|finaliza|confirmar pedido|confirmo el pedido|terminar pedido|completar pedido)\\b/i.test(lowQuestion);
      if (!orderAction && wantsToFinalize) {
        orderAction = { type: 'create_order' };
      }

      // Guardrail anti-alucinación: limpiar afirmaciones prematuras de éxito si el sistema aún debe validar/ejecutar
      const falseSuccessRegex = /(pedido\\s+(finalizado|confirmado|registrado|creado)|he\\s+finalizado\\s+tu\\s+pedido|tu\\s+pedido\\s+ha\\s+sido\\s+(registrado|confirmado|finalizado)|agregado\\s+a\\s+tu\\s+carrito|agrego\\s+a\\s+tu\\s+carrito)/i;
      if (falseSuccessRegex.test(rawAnswer) && !orderAction && !cartAction) {
        rawAnswer = 'Para gestionar tu pedido necesito confirmar primero los productos en tu carrito y tus datos reales (nombre, teléfono y tipo de entrega). ¿Qué producto deseas agregar o qué datos me confirmas?';
      }

      let suggestion: PublicMenuChatbotOutput['suggestion'] = undefined;
      if (detectedProductId) {
        try {
          const ruleSuggestion = await getSuggestion({ businessId, productId: detectedProductId });
          if (
            ruleSuggestion &&
            ruleSuggestion.ruleId &&
            ruleSuggestion.suggestionType !== 'none' &&
            ruleSuggestion.suggestedProduct &&
            typeof ruleSuggestion.suggestedProduct.id === 'string' &&
            ruleSuggestion.suggestedProduct.id.trim().length > 0 &&
            typeof ruleSuggestion.suggestedProduct.name === 'string' &&
            ruleSuggestion.suggestedProduct.name.trim().length > 0 &&
            typeof ruleSuggestion.suggestedProduct.price === 'number' &&
            Number.isFinite(ruleSuggestion.suggestedProduct.price) &&
            ruleSuggestion.suggestedProduct.price > 0
          ) {
            suggestion = {
              suggestedProductId: ruleSuggestion.suggestedProduct.id,
              suggestionType: ruleSuggestion.suggestionType,
              reason: ruleSuggestion.reason || \`Combo recomendado con \${ruleSuggestion.suggestedProduct.name}\`,
              ruleId: ruleSuggestion.ruleId,
            };
          }
        } catch (e) {}
      }

      return {
        answer: rawAnswer,
        source: 'ai_generated',
        detectedProductId,
        detectedCouponCode,
        ...(cartAction ? { cartAction } : {}),
        ...(orderAction ? { orderAction } : {}),
        ...(suggestion ? { suggestion } : {}),
      };`
    }
  ]);
  filesToWrite.push({ file, updated });
}

// 4. src/components/public-menu-chatbot/PublicMenuChatWidget.tsx
{
  const file = 'src/components/public-menu-chatbot/PublicMenuChatWidget.tsx';
  ensureBackup(file);
  const updated = replaceExact(file, [
    {
      label: 'Importar CartItem, Coupon, Promotion, PricingContext, calcularPrecioCliente, promotionService y createChatOrder',
      find: `import type { Module } from '@/models/module';
import type { Product } from '@/models/product';
import { motion, AnimatePresence } from 'framer-motion';
import { useToast } from '@/hooks/use-toast';
import { couponService } from '@/services/coupon-service';`,
      replace: `import type { Module } from '@/models/module';
import type { Product } from '@/models/product';
import type { CartItem } from '@/models/cart';
import type { Coupon } from '@/models/coupon';
import type { Promotion } from '@/models/promotion';
import type { LandingHeaderConfigData } from '@/models/landing-page';
import { calcularPrecioCliente, type PricingContext, type CanalPedido } from '@/constants/pricingPlans';
import { promotionService } from '@/services/promotion-service';
import { createChatOrder } from '@/services/chat-order-service';
import { motion, AnimatePresence } from 'framer-motion';
import { useToast } from '@/hooks/use-toast';`
    },
    {
      label: 'Extender props opcionales de PublicMenuChatWidget para carrito real y checkout real',
      find: `interface PublicMenuChatWidgetProps {
  businessId: string;
  isPreview?: boolean;
  products?: Product[];
  cartItems?: { id: string }[];
  onAddToCart?: (product: Product, quantity: number) => void;
  onApplyCoupon?: (code: string) => Promise<{ success: boolean, message?: string }>;
}`,
      replace: `interface PublicMenuChatWidgetProps {
  businessId: string;
  isPreview?: boolean;
  products?: Product[];
  cartItems?: CartItem[];
  onAddToCart?: (product: Product, quantity: number) => void;
  onClearCart?: () => void;
  onApplyCoupon?: (code: string) => Promise<{ success: boolean, message?: string }>;
  businessInfo?: LandingHeaderConfigData['businessInfo'] | null;
  planContext?: PricingContext;
  channel?: CanalPedido;
  origin?: string;
  appliedCoupon?: Coupon | null;
  promotions?: Promotion[];
}`
    },
    {
      label: 'Desestructurar nuevas props opcionales y helper de precio real',
      find: `export function PublicMenuChatWidget({ businessId, isPreview = false, products = [], cartItems = [], onAddToCart, onApplyCoupon }: PublicMenuChatWidgetProps) {`,
      replace: `const formatChatCurrency = (value: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(value);

export function PublicMenuChatWidget({
  businessId,
  isPreview = false,
  products = [],
  cartItems = [],
  onAddToCart,
  onClearCart,
  onApplyCoupon,
  businessInfo = null,
  planContext,
  channel = 'domicilio',
  origin = 'web',
  appliedCoupon = null,
  promotions = [],
}: PublicMenuChatWidgetProps) {`
    },
    {
      label: 'Conectar handleSend con cartItems reales, onAddToCart real y createChatOrder real',
      find: `      const result = await publicMenuChatbotFlow({ businessId, question: userMsg, sessionId, history: chatHistory });

      const botMessage: LocalMessage = { role: 'model', content: result.answer, timestamp: new Date() };

      // Lógica de Cupones Transaccional
      if (result.detectedCouponCode && onApplyCoupon) {
        const couponResult = await onApplyCoupon(result.detectedCouponCode);
        if (couponResult.success) {
            botMessage.content += \`\\n\\n✅ ¡Cupón **\${result.detectedCouponCode}** aplicado con éxito al carrito!\`;
        } else {
            botMessage.content += \`\\n\\n⚠️ No pude aplicar el cupón **\${result.detectedCouponCode}**: \${couponResult.message}\`;
        }
      }

      // Lógica de Sugerencias (solo si el backend entrega una sugerencia válida de una regla activa)
      if (result.detectedProductId && !isPreview) {
        const originalProduct = products.find(p => 
            p.id === result.detectedProductId || 
            p.name.toLowerCase().trim() === result.detectedProductId?.toLowerCase().trim()
        );

        if (originalProduct) {
            botMessage.detectedProductId = originalProduct.id;
        }

        if (originalProduct && result.suggestion && result.suggestion.ruleId) {
            const suggestedProduct = products.find(p => p.id === result.suggestion?.suggestedProductId);
            const alreadyInCart = cartItems.some(item => item.id === result.suggestion?.suggestedProductId);

            if (
              isValidCatalogProduct(suggestedProduct) &&
              suggestedProduct.id !== originalProduct.id &&
              !alreadyInCart
            ) {
                botMessage.suggestionData = {
                    originalProductId: originalProduct.id,
                    suggestedProductId: suggestedProduct.id,
                    reason: result.suggestion.reason || \`Combo recomendado con \${suggestedProduct.name}\`,
                    ruleId: result.suggestion.ruleId
                };
                updateSuggestionMetrics({ businessId, ruleId: result.suggestion.ruleId, event: 'shown' });
            }
        }
      }`,
      replace: `      const serializedCart = cartItems.map(item => ({
        productId: item.id,
        name: item.name,
        quantity: item.quantity,
        unitPrice: item.appliedPromotion?.discountedPrice ?? item.price,
      }));

      const result = await publicMenuChatbotFlow({
        businessId,
        question: userMsg,
        sessionId,
        history: chatHistory,
        channel,
        cartItems: serializedCart,
      });

      const botMessage: LocalMessage = { role: 'model', content: result.answer, timestamp: new Date() };
      let effectiveCartItems: CartItem[] = [...cartItems];

      // 1. ACCIÓN REAL: AGREGAR AL CARRITO DE LA UI
      if (result.cartAction?.type === 'add' && !isPreview) {
        const targetProduct = products.find(p =>
          p.id === result.cartAction?.productId ||
          p.name.toLowerCase().trim() === result.cartAction?.productId.toLowerCase().trim()
        );
        const qty = Math.max(1, result.cartAction.quantity || 1);

        if (targetProduct && onAddToCart) {
          onAddToCart(targetProduct, qty);

          const effectiveBase = targetProduct.basePrice ?? targetProduct.price;
          const effectiveClient = planContext ? calcularPrecioCliente(effectiveBase, planContext, channel) : effectiveBase;
          const pricedProduct: Product = { ...targetProduct, price: effectiveClient, basePrice: effectiveBase };
          const discountInfo = promotionService.calculateDiscountedPrice(pricedProduct, promotions || []);
          const finalUnitPrice = discountInfo.hasDiscount ? discountInfo.finalPrice : effectiveClient;

          const existingIdx = effectiveCartItems.findIndex(i => i.id === targetProduct.id);
          if (existingIdx >= 0) {
            effectiveCartItems[existingIdx] = {
              ...effectiveCartItems[existingIdx],
              quantity: effectiveCartItems[existingIdx].quantity + qty,
            };
          } else {
            effectiveCartItems.push({
              ...pricedProduct,
              quantity: qty,
              ...(discountInfo.hasDiscount && discountInfo.promotion ? {
                appliedPromotion: {
                  type: discountInfo.promotion.type as 'percentage' | 'fixed',
                  originalPrice: discountInfo.originalPrice,
                  discountedPrice: discountInfo.finalPrice,
                  promotionId: discountInfo.promotion.id,
                }
              } : {}),
            });
          }

          botMessage.content += \`\\n\\n🛒 Agregado a tu carrito: **\${qty} × \${targetProduct.name}** (\${formatChatCurrency(finalUnitPrice)} c/u).\`;
          toast({ title: 'Producto añadido al carrito', description: \`\${qty} × \${targetProduct.name}\` });
        } else {
          botMessage.content = \`⚠️ No pude agregar ese producto al carrito porque no está disponible en el catálogo actual.\`;
        }
      }

      // 2. Lógica de Cupones Transaccional
      if (result.detectedCouponCode && onApplyCoupon) {
        const couponResult = await onApplyCoupon(result.detectedCouponCode);
        if (couponResult.success) {
            botMessage.content += \`\\n\\n✅ ¡Cupón **\${result.detectedCouponCode}** aplicado con éxito al carrito!\`;
        } else {
            botMessage.content += \`\\n\\n⚠️ No pude aplicar el cupón **\${result.detectedCouponCode}**: \${couponResult.message}\`;
        }
      }

      // 3. ACCIÓN REAL: CREAR PEDIDO SOLO SI HAY CARRITO Y DATOS COMPLETOS
      if (result.orderAction?.type === 'create_order' && !isPreview) {
        const orderResult = await createChatOrder({
          firestore,
          businessId,
          cartItems: effectiveCartItems,
          customerName: result.orderAction.customerName,
          customerPhone: result.orderAction.customerPhone,
          tipoEntrega: result.orderAction.tipoEntrega,
          customerAddress: result.orderAction.customerAddress,
          paymentMethod: result.orderAction.paymentMethod,
          notes: result.orderAction.notes,
          businessInfo,
          planContext,
          origin,
          appliedCoupon,
        });

        if (orderResult.success) {
          onClearCart?.();
          effectiveCartItems = [];
          const shortId = orderResult.orderId.slice(-7).toUpperCase();
          botMessage.content = \`✅ ¡Pedido registrado con éxito! (**#\${shortId}**)\\n\\n• **Cliente:** \${orderResult.orderData.customerName}\\n• **Entrega:** \${orderResult.orderData.customerAddress}\\n• **Total:** \${formatChatCurrency(orderResult.total)}\\n\\nTu carrito ha sido vaciado y el negocio ya recibió tu pedido.\`;
          toast({ title: '¡Pedido registrado!', description: \`Pedido #\${shortId} enviado al negocio.\` });
        } else {
          botMessage.content = \`⚠️ No pude finalizar tu pedido todavía: \${orderResult.message}\`;
        }
      }

      // 4. Lógica de Sugerencias (solo si el backend entrega una sugerencia válida de una regla activa y no se cerró el pedido)
      if (result.detectedProductId && !isPreview && effectiveCartItems.length > 0) {
        const originalProduct = products.find(p => 
            p.id === result.detectedProductId || 
            p.name.toLowerCase().trim() === result.detectedProductId?.toLowerCase().trim()
        );

        if (originalProduct) {
            botMessage.detectedProductId = originalProduct.id;
        }

        if (originalProduct && result.suggestion && result.suggestion.ruleId) {
            const suggestedProduct = products.find(p => p.id === result.suggestion?.suggestedProductId);
            const alreadyInCart = effectiveCartItems.some(item => item.id === result.suggestion?.suggestedProductId);

            if (
              isValidCatalogProduct(suggestedProduct) &&
              suggestedProduct.id !== originalProduct.id &&
              !alreadyInCart
            ) {
                botMessage.suggestionData = {
                    originalProductId: originalProduct.id,
                    suggestedProductId: suggestedProduct.id,
                    reason: result.suggestion.reason || \`Combo recomendado con \${suggestedProduct.name}\`,
                    ruleId: result.suggestion.ruleId
                };
                updateSuggestionMetrics({ businessId, ruleId: result.suggestion.ruleId, event: 'shown' });
            }
        }
      }`
    },
    {
      label: 'Mostrar precio final con calcularPrecioCliente en la tarjeta de sugerencia',
      find: `<p className="text-xs font-black text-emerald-600 mt-0.5">\${suggested.price.toLocaleString('es-CO')}</p>`,
      replace: `<p className="text-xs font-black text-emerald-600 mt-0.5">{formatChatCurrency(planContext ? calcularPrecioCliente(suggested.basePrice ?? suggested.price, planContext, channel) : suggested.price)}</p>`
    }
  ]);
  filesToWrite.push({ file, updated });
}

// 5. src/app/(public)/catalog/[businessId]/page.tsx
{
  const file = 'src/app/(public)/catalog/[businessId]/page.tsx';
  ensureBackup(file);
  const updated = replaceExact(file, [
    {
      label: 'Conectar PublicMenuChatWidget con onClearCart, businessInfo, planContext, channel, origin, appliedCoupon y promotions',
      find: `            <PublicMenuChatWidget 
                businessId={pageData.resolvedBusinessId!} 
                products={pageData.products || []}
                cartItems={cartItems}
                onAddToCart={handleAddToCart}
                onApplyCoupon={handleApplyCouponFromChat}
            />`,
      replace: `            <PublicMenuChatWidget 
                businessId={pageData.resolvedBusinessId!} 
                products={pageData.products || []}
                cartItems={cartItems}
                onAddToCart={handleAddToCart}
                onClearCart={() => setCartItems([])}
                onApplyCoupon={handleApplyCouponFromChat}
                businessInfo={pageData.headerConfig?.businessInfo || null}
                planContext={pricingContext}
                channel={activeCanal}
                origin={orderOrigin}
                appliedCoupon={appliedCoupon}
                promotions={pageData.promotions || []}
            />`
    }
  ]);
  filesToWrite.push({ file, updated });
}

console.log('\n=== CREANDO ARCHIVO NUEVO Y APLICANDO CAMBIOS QUIRÚRGICOS ===');
const newServicePath = 'src/services/chat-order-service.ts';
fs.mkdirSync(path.dirname(newServicePath), { recursive: true });
fs.writeFileSync(newServicePath, chatOrderServiceCode, 'utf8');
console.log(`🆕 Creado: ${newServicePath}`);

for (const { file, updated } of filesToWrite) {
  fs.writeFileSync(file, updated, 'utf8');
  console.log(`💾 Guardado: ${file}`);
}

console.log('\n=== DIFF DE VERIFICACIÓN (git diff) ===');
try {
  const diff = execSync('git diff -- ' + filesToWrite.map(f => `"${f.file}"`).join(' '), { encoding: 'utf8' });
  console.log(diff || '(sin cambios detectados)');
} catch (e) {
  console.log('No se pudo ejecutar git diff:', e.message);
}

console.log('\n=== VERIFICACIÓN TYPESCRIPT (npx tsc --noEmit) ===');
try {
  execSync('npx tsc --noEmit', { stdio: 'inherit' });
  console.log('✅ TypeScript OK (0 errores).');
} catch (e) {
  console.error('❌ TypeScript reportó errores.');
  process.exit(1);
}
