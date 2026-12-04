const fs = require('fs');
const { execSync } = require('child_process');

function ensureBackup(filePath) {
  const bak = `${filePath}.bak`;
  if (!fs.existsSync(bak)) {
    fs.copyFileSync(filePath, bak);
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

const filesToWrite = [];

// 1. src/services/chat-order-service.ts — Una sola fuente de verdad (calculateChatOrderSummary + createChatOrder + payment helpers)
{
  const file = 'src/services/chat-order-service.ts';
  ensureBackup(file);
  const updated = replaceExact(file, [
    {
      label: 'Importar PaymentSettings y Promotion sin usar any',
      find: `import type { CartItem } from '@/models/cart';
import type { Coupon } from '@/models/coupon';
import type { LandingHeaderConfigData } from '@/models/landing-page';
import type { Order, OrderItem, OrderStatus, TipoEntrega } from '@/models/order';`,
      replace: `import type { CartItem } from '@/models/cart';
import type { Coupon } from '@/models/coupon';
import type { Promotion } from '@/models/promotion';
import type { PaymentSettings } from '@/models/payment-settings';
import type { LandingHeaderConfigData } from '@/models/landing-page';
import type { Order, OrderItem, OrderStatus, TipoEntrega } from '@/models/order';`
    },
    {
      label: 'Extender CreateChatOrderParams con promotions y paymentSettings',
      find: `export interface CreateChatOrderParams {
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
}`,
      replace: `export interface EnabledPaymentMethodOption {
  key: 'nequi' | 'bancolombia' | 'daviplata' | 'breB' | 'pagoContraEntrega';
  label: string;
}

export interface ChatOrderSummaryCalculation {
  channel: CanalPedido;
  orderItems: OrderItem[];
  subtotalProducts: number;
  publishedSubtotal: number;
  discountAmount: number;
  discountLabel: string;
  packagingCost: number;
  deliveryFee: number;
  serviceFee: number;
  vatRate: number;
  vatAmount: number;
  total: number;
}

export interface CalculateChatOrderSummaryParams {
  cartItems: CartItem[];
  tipoEntrega?: TipoEntrega | null;
  businessInfo?: LandingHeaderConfigData['businessInfo'] | null;
  planContext?: PricingContext;
  origin?: string;
  appliedCoupon?: Coupon | null;
  promotions?: Promotion[];
}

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
  promotions?: Promotion[];
  paymentSettings?: PaymentSettings | null;
}`
    },
    {
      label: 'Exportar calculateChatOrderSummary, getEnabledPaymentMethods, resolvePaymentMethodKey y formatChatOrderBreakdownText y usarlos en createChatOrder',
      find: `export async function createChatOrder(params: CreateChatOrderParams): Promise<CreateChatOrderResult> {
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

    let whatsappNotification: ChatWhatsAppNotificationResult = { mode: 'no_phone', sent: false };
    try {
      whatsappNotification = await notifyBusinessChatOrder({
        businessId,
        orderId,
        businessPhoneFallback: businessInfo?.phone || null,
      });
    } catch (notifyErr: any) {
      console.error('[ChatOrderService] Error en notificación WhatsApp (pedido guardado):', notifyErr?.message || notifyErr);
      whatsappNotification = {
        mode: 'no_phone',
        sent: false,
        error: notifyErr?.message || 'Error al notificar por WhatsApp',
      };
    }

    return { success: true, orderId, total, orderData, whatsappNotification };
  } catch (error: any) {
    return {
      success: false,
      reason: 'write_error',
      message: error?.message || 'Ocurrió un error al registrar el pedido en la base de datos.',
    };
  }
}`,
      replace: `const formatCurrencyCOP = (value: number): string =>
  new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
  }).format(value);

export function getEnabledPaymentMethods(paymentSettings?: PaymentSettings | null): EnabledPaymentMethodOption[] {
  if (!paymentSettings) return [];
  const options: EnabledPaymentMethodOption[] = [];
  if (paymentSettings.nequi?.enabled) options.push({ key: 'nequi', label: 'Nequi' });
  if (paymentSettings.bancolombia?.enabled) options.push({ key: 'bancolombia', label: 'Bancolombia' });
  if (paymentSettings.daviplata?.enabled) options.push({ key: 'daviplata', label: 'Daviplata' });
  if (paymentSettings.breB?.enabled) options.push({ key: 'breB', label: 'Bre-B' });
  if (paymentSettings.pagoContraEntrega?.enabled) options.push({ key: 'pagoContraEntrega', label: 'Pago contra entrega' });
  return options;
}

export function resolvePaymentMethodKey(
  rawMethod: string | undefined,
  paymentSettings?: PaymentSettings | null
): EnabledPaymentMethodOption | null {
  const clean = (rawMethod || '')
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\\u0300-\\u036f]/g, '');
  if (!clean) return null;

  const enabled = getEnabledPaymentMethods(paymentSettings);
  const candidates: EnabledPaymentMethodOption[] =
    enabled.length > 0
      ? enabled
      : [
          { key: 'nequi', label: 'Nequi' },
          { key: 'bancolombia', label: 'Bancolombia' },
          { key: 'daviplata', label: 'Daviplata' },
          { key: 'breB', label: 'Bre-B' },
          { key: 'pagoContraEntrega', label: 'Pago contra entrega' },
        ];

  for (const opt of candidates) {
    if (opt.key === 'nequi' && clean.includes('nequi')) return opt;
    if (opt.key === 'bancolombia' && clean.includes('bancolombia')) return opt;
    if (opt.key === 'daviplata' && clean.includes('daviplata')) return opt;
    if (opt.key === 'breB' && (clean.includes('bre-b') || clean.includes('breb') || clean.includes('bre b'))) return opt;
    if (
      opt.key === 'pagoContraEntrega' &&
      (clean.includes('contra entrega') || clean.includes('contraentrega') || clean.includes('pagocontraentrega') || clean.includes('efectivo contra'))
    ) {
      return opt;
    }
  }
  return null;
}

export function computeOrderSubtotalForCoupons(cartItems: CartItem[], planContext?: PricingContext): number {
  return cartItems.reduce((sum, item) => {
    const unitPrice =
      planContext?.planType === 'hibrido' && item.basePrice
        ? item.appliedPromotion?.discountedPrice ?? item.basePrice
        : item.appliedPromotion?.discountedPrice ?? item.price;
    return sum + unitPrice * item.quantity;
  }, 0);
}

export function calculateChatOrderSummary(params: CalculateChatOrderSummaryParams): ChatOrderSummaryCalculation {
  const {
    cartItems,
    tipoEntrega = 'domicilio',
    businessInfo = null,
    planContext,
    origin = 'web',
    appliedCoupon = null,
    promotions = [],
  } = params;

  const effectiveDelivery: TipoEntrega = tipoEntrega === 'recoger_en_tienda' ? 'recoger_en_tienda' : 'domicilio';
  const channel: CanalPedido =
    effectiveDelivery === 'recoger_en_tienda' || origin === 'qr' || origin === 'mesa' ? 'mesa' : 'domicilio';

  const packagingCost = cartItems.reduce((sum, item) => sum + ((item.packagingCost ?? 0) * item.quantity), 0);
  const totalQuantity = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  const subtotalProducts = computeOrderSubtotalForCoupons(cartItems, planContext);
  const publishedSubtotal = cartItems.reduce((sum, item) => {
    const unitPrice = item.appliedPromotion?.discountedPrice ?? item.price;
    return sum + unitPrice * item.quantity;
  }, 0);

  const applicableGlobalPromo =
    promotions.find(
      (p) =>
        p.isActive &&
        p.showInCheckout &&
        p.applicableTo === 'order' &&
        p.minQuantity !== undefined &&
        totalQuantity >= p.minQuantity
    ) ?? null;

  let couponDiscountAmount = 0;
  if (appliedCoupon) {
    couponDiscountAmount =
      appliedCoupon.tipo === 'porcentaje'
        ? subtotalProducts * (appliedCoupon.valor / 100)
        : Math.min(appliedCoupon.valor, subtotalProducts);
  }

  let orderDiscountAmount = 0;
  if (applicableGlobalPromo) {
    if (applicableGlobalPromo.type === 'percentage') {
      orderDiscountAmount = subtotalProducts * (applicableGlobalPromo.discountValue / 100);
    } else if (applicableGlobalPromo.type === 'fixed') {
      orderDiscountAmount = Math.min(applicableGlobalPromo.discountValue, subtotalProducts);
    }
  }

  let discountAmount = 0;
  let discountLabel = '';
  if (couponDiscountAmount >= orderDiscountAmount && couponDiscountAmount > 0 && appliedCoupon) {
    discountAmount = couponDiscountAmount;
    discountLabel = \`Cupón (\${appliedCoupon.codigo})\`;
  } else if (orderDiscountAmount > couponDiscountAmount) {
    discountAmount = orderDiscountAmount;
    discountLabel = 'Descuento por cantidad';
  }

  const serviceFee = cartItems.reduce((acc, item) => {
    const basePrice = item.basePrice ?? item.price;
    const fee = calcularTarifaServicio(basePrice, planContext, channel);
    return acc + fee * item.quantity;
  }, 0);

  const subtotalBeforeVat = subtotalProducts - discountAmount + packagingCost;
  const vatRate = businessInfo?.vatRate ?? 0;
  const vatAmount = subtotalBeforeVat * (vatRate / 100);
  const deliveryFee = effectiveDelivery === 'domicilio' ? (businessInfo?.deliveryFee ?? 0) : 0;
  const total = subtotalBeforeVat + vatAmount + deliveryFee + serviceFee;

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

  return {
    channel,
    orderItems,
    subtotalProducts,
    publishedSubtotal,
    discountAmount,
    discountLabel,
    packagingCost,
    deliveryFee,
    serviceFee,
    vatRate,
    vatAmount,
    total,
  };
}

export function formatChatOrderBreakdownText(
  summary: ChatOrderSummaryCalculation,
  tipoEntrega?: TipoEntrega | null,
  enabledPaymentMethods: EnabledPaymentMethodOption[] = []
): string {
  const lines: string[] = ['📋 **Resumen real de tu pedido:**'];

  for (const item of summary.orderItems) {
    lines.push(\`- \${item.quantity} × \${item.productName}: \${formatCurrencyCOP(item.subtotal)}\`);
  }

  lines.push('');
  lines.push(\`- Subtotal (productos): **\${formatCurrencyCOP(summary.subtotalProducts)}**\`);

  if (summary.discountAmount > 0) {
    lines.push(\`- Descuento (\${summary.discountLabel}): **-\${formatCurrencyCOP(summary.discountAmount)}**\`);
  }
  if (summary.packagingCost > 0) {
    lines.push(\`- Empaque: **\${formatCurrencyCOP(summary.packagingCost)}**\`);
  }
  if (tipoEntrega === 'recoger_en_tienda') {
    lines.push('- Envío: **Gratis (recoger en tienda)**');
  } else {
    lines.push(\`- Envío (domicilio): **\${summary.deliveryFee > 0 ? formatCurrencyCOP(summary.deliveryFee) : 'Gratis'}**\`);
  }
  if (summary.serviceFee > 0) {
    lines.push(\`- Tarifa de servicio Markix: **\${formatCurrencyCOP(summary.serviceFee)}**\`);
  }
  if (summary.vatAmount > 0) {
    lines.push(\`- IVA (\${summary.vatRate}%): **\${formatCurrencyCOP(summary.vatAmount)}**\`);
  }

  lines.push(\`- **Total definitivo: \${formatCurrencyCOP(summary.total)}**\`);

  if (enabledPaymentMethods.length > 0) {
    lines.push('');
    lines.push(\`¿Con qué método de pago deseas confirmar tu pedido? Opciones disponibles: **\${enabledPaymentMethods.map((m) => m.label).join(', ')}**.\`);
  }

  return lines.join('\\n');
}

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
    promotions = [],
    paymentSettings = null,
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

  const enabledMethods = getEnabledPaymentMethods(paymentSettings);
  const resolvedPayment = resolvePaymentMethodKey(paymentMethod, paymentSettings);

  const missingFields: string[] = [];
  if (cleanName.length < 2) missingFields.push('nombre completo');
  if (phoneDigits.length < 7) missingFields.push('teléfono / WhatsApp válido');
  if (!deliveryType) {
    missingFields.push('tipo de entrega (domicilio o recoger en tienda)');
  } else if (deliveryType === 'domicilio' && cleanAddress.length < 3) {
    missingFields.push('dirección de entrega');
  }
  if (enabledMethods.length > 0 && !resolvedPayment) {
    missingFields.push(\`método de pago (\${enabledMethods.map((m) => m.label).join(', ')})\`);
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
    const summary = calculateChatOrderSummary({
      cartItems,
      tipoEntrega: confirmedDeliveryType,
      businessInfo,
      planContext,
      origin,
      appliedCoupon,
      promotions,
    });

    const ordersCollectionRef = collection(firestore, \`businesses/\${businessId}/orders\`);
    const newOrderRef = doc(ordersCollectionRef);
    const orderId = newOrderRef.id;
    const now = new Date().toISOString();

    const cleanPropOrigin = (origin || '').toLowerCase().trim().replace(/[^a-z0-9-]/g, '');
    const finalOrigin = cleanPropOrigin && cleanPropOrigin !== 'web' ? cleanPropOrigin : getAttribution();
    const finalPaymentKey = resolvedPayment?.key || (paymentMethod || '').trim() || 'pagoContraEntrega';

    const orderData: Order = {
      id: orderId,
      businessId,
      customerName: cleanName,
      customerEmail: '',
      customerPhone: cleanPhone,
      customerPhoneNormalized: normalizePhoneNumber(cleanPhone),
      customerAddress: confirmedDeliveryType === 'domicilio' ? cleanAddress : 'Recogida en tienda',
      items: summary.orderItems,
      subtotal: summary.subtotalProducts,
      discountAmount: summary.discountAmount,
      discountLabel: summary.discountLabel,
      packagingCost: summary.packagingCost,
      deliveryFee: summary.deliveryFee,
      serviceFee: summary.serviceFee,
      channel: summary.channel,
      vatAmount: summary.vatAmount,
      total: summary.total,
      paymentMethod: finalPaymentKey,
      orderDate: now,
      orderStatus: 'Pendiente' as OrderStatus,
      tipoEntrega: confirmedDeliveryType,
      origin: finalOrigin,
      ...(notes ? { notes } : {}),
    };

    const cleanOrderData = JSON.parse(JSON.stringify(orderData));
    await setDocumentNonBlocking(newOrderRef, cleanOrderData);

    if (appliedCoupon?.id) {
      couponService.incrementUsage(appliedCoupon.id).catch((e: unknown) => console.error('[Coupon] Error:', e));
    }
    registerPublicOrderTracking(firestore, businessId, orderData);

    let whatsappNotification: ChatWhatsAppNotificationResult = { mode: 'no_phone', sent: false };
    try {
      whatsappNotification = await notifyBusinessChatOrder({
        businessId,
        orderId,
        businessPhoneFallback: businessInfo?.phone || null,
      });
    } catch (notifyErr: unknown) {
      const msg = notifyErr instanceof Error ? notifyErr.message : 'Error al notificar por WhatsApp';
      console.error('[ChatOrderService] Error en notificación WhatsApp (pedido guardado):', msg);
      whatsappNotification = {
        mode: 'no_phone',
        sent: false,
        error: msg,
      };
    }

    return { success: true, orderId, total: summary.total, orderData, whatsappNotification };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Ocurrió un error al registrar el pedido en la base de datos.';
    return {
      success: false,
      reason: 'write_error',
      message: msg,
    };
  }
}`
    }
  ]);
  filesToWrite.push({ file, updated });
}

// 2. src/models/public-menu-chatbot.ts — Agregar contexto de métodos de pago y borrador de orden (orderDraft) sin any
{
  const file = 'src/models/public-menu-chatbot.ts';
  ensureBackup(file);
  const updated = replaceExact(file, [
    {
      label: 'Agregar enabledPaymentMethods y appliedCouponCode opcionales al InputSchema',
      find: `  cartItems: z.array(z.object({
    productId: z.string(),
    name: z.string(),
    quantity: z.number(),
    unitPrice: z.number(),
  })).optional().describe('Estado real actual del carrito en la UI'),
});`,
      replace: `  cartItems: z.array(z.object({
    productId: z.string(),
    name: z.string(),
    quantity: z.number(),
    unitPrice: z.number(),
  })).optional().describe('Estado real actual del carrito en la UI'),
  enabledPaymentMethods: z.array(z.string()).optional().describe('Métodos de pago reales habilitados para el negocio'),
  appliedCouponCode: z.string().optional().describe('Código de cupón actualmente aplicado en el carrito'),
});`
    }
  ]);
  filesToWrite.push({ file, updated });
}

// 3. src/ai/flows/public-menu-chatbot-flow.ts — Prohibir cálculos inventados, inyectar métodos de pago reales y extraer datos parciales
{
  const file = 'src/ai/flows/public-menu-chatbot-flow.ts';
  ensureBackup(file);
  const updated = replaceExact(file, [
    {
      label: 'Formatear métodos de pago reales del negocio para el prompt',
      find: `      const formattedCart = (input.cartItems && input.cartItems.length > 0)
        ? input.cartItems.map(item => \`- \${item.quantity} x \${item.name} (ID: \${item.productId}): \${formatPriceCOP(item.unitPrice)} c/u\`).join('\\n')
        : 'El carrito está VACÍO.';`,
      replace: `      const formattedCart = (input.cartItems && input.cartItems.length > 0)
        ? input.cartItems.map(item => \`- \${item.quantity} x \${item.name} (ID: \${item.productId}): \${formatPriceCOP(item.unitPrice)} c/u\`).join('\\n')
        : 'El carrito está VACÍO.';
      const formattedPayments = (input.enabledPaymentMethods && input.enabledPaymentMethods.length > 0)
        ? input.enabledPaymentMethods.join(', ')
        : 'Consultar opciones disponibles';
      const activeCouponLine = input.appliedCouponCode ? \`Cupón aplicado actualmente en el carrito: \${input.appliedCouponCode}\` : 'Sin cupón aplicado aún.';`
    },
    {
      label: 'Inyectar métodos de pago reales y reglas estrictas de no calcular totales inventados',
      find: `ESTADO ACTUAL DEL CARRITO REAL DEL CLIENTE:
\${formattedCart}

CUPONES DE DESCUENTO ACTIVOS (Solo estos son reales):`,
      replace: `ESTADO ACTUAL DEL CARRITO REAL DEL CLIENTE:
\${formattedCart}
\${activeCouponLine}

MÉTODOS DE PAGO HABILITADOS DEL NEGOCIO (Usa SOLO estos):
\${formattedPayments}

CUPONES DE DESCUENTO ACTIVOS (Solo estos son reales):`
    },
    {
      label: 'Actualizar regla 9 para capturar datos de pedido en cualquier turno y prohibir cálculo manual de totales/descuentos por el LLM',
      find: `9. CARRITO Y PEDIDOS DE PRODUCTOS (ACCIÓN REAL OBLIGATORIA):
   - Si el cliente pide, solicita o quiere agregar un producto del catálogo al pedido/carrito (ej. "hazme un pedido de...", "agrega...", "quiero..."), emite siempre al final:
     [ADD_TO_CART: {"productId":"ID_DEL_PRODUCTO","quantity":1}]
   - Si el cliente quiere finalizar/confirmar el pedido (o proporciona sus datos para completarlo), emite al final:
     [CREATE_ORDER: {"customerName":"...","customerPhone":"...","tipoEntrega":"domicilio|recoger_en_tienda","customerAddress":"...","paymentMethod":"..."}]
     (Deja vacío "" cualquier dato que el cliente NO haya dado; NUNCA inventes datos ni asumas valores).
   - Nunca afirmes haber agregado al carrito, registrado o finalizado un pedido sin que el sistema te confirme el éxito de esa acción. Si faltan datos (nombre, teléfono, entrega), pídelos antes de finalizar. No inventes estados.\`;`,
      replace: `9. CARRITO Y PEDIDOS DE PRODUCTOS (ACCIÓN REAL OBLIGATORIA):
   - Si el cliente pide, solicita o quiere agregar un producto del catálogo al pedido/carrito (ej. "hazme un pedido de...", "agrega...", "quiero..."), emite siempre al final:
     [ADD_TO_CART: {"productId":"ID_DEL_PRODUCTO","quantity":1}]
   - Cada vez que el cliente proporcione datos para el pedido (nombre, teléfono, tipo de entrega, dirección o método de pago) o quiera finalizarlo/confirmarlo, emite al final:
     [CREATE_ORDER: {"customerName":"...","customerPhone":"...","tipoEntrega":"domicilio|recoger_en_tienda","customerAddress":"...","paymentMethod":"..."}]
     (Incluye los datos ya conocidos de la conversación y deja "" en los que falten; NUNCA inventes datos ni métodos de pago fuera de la lista habilitada).
   - REGLA DE CÁLCULO ÚNICO: NUNCA calcules descuentos en pesos, subtotales, envío, IVA, tarifa de servicio ni totales finales en tu texto (el motor oficial del sistema adjuntará automáticamente el desglose exacto calculado con el carrito real).
   - Nunca afirmes haber agregado al carrito, registrado o finalizado un pedido sin que el sistema te confirme el éxito de esa acción. Si faltan datos (nombre, teléfono, entrega o método de pago), pídelos antes de finalizar. No inventes estados.\`;`
    }
  ]);
  filesToWrite.push({ file, updated });
}

// 4. src/components/public-menu-chatbot/PublicMenuChatWidget.tsx — Sincronizar borrador, cupón, resumen real del motor y confirmación sin discrepancias
{
  const file = 'src/components/public-menu-chatbot/PublicMenuChatWidget.tsx';
  ensureBackup(file);
  const updated = replaceExact(file, [
    {
      label: 'Importar PaymentSettings, calculateChatOrderSummary, getEnabledPaymentMethods, resolvePaymentMethodKey, formatChatOrderBreakdownText',
      find: `import type { LandingHeaderConfigData } from '@/models/landing-page';
import { calcularPrecioCliente, type PricingContext, type CanalPedido } from '@/constants/pricingPlans';
import { promotionService } from '@/services/promotion-service';
import { createChatOrder } from '@/services/chat-order-service';`,
      replace: `import type { LandingHeaderConfigData } from '@/models/landing-page';
import type { PaymentSettings } from '@/models/payment-settings';
import type { TipoEntrega } from '@/models/order';
import { calcularPrecioCliente, type PricingContext, type CanalPedido } from '@/constants/pricingPlans';
import { promotionService } from '@/services/promotion-service';
import {
  calculateChatOrderSummary,
  createChatOrder,
  formatChatOrderBreakdownText,
  getEnabledPaymentMethods,
  resolvePaymentMethodKey,
} from '@/services/chat-order-service';`
    },
    {
      label: 'Extender props opcionales con paymentSettings y callback onApplyCoupon con coupon opcional',
      find: `  onClearCart?: () => void;
  onApplyCoupon?: (code: string) => Promise<{ success: boolean, message?: string }>;
  businessInfo?: LandingHeaderConfigData['businessInfo'] | null;
  planContext?: PricingContext;
  channel?: CanalPedido;
  origin?: string;
  appliedCoupon?: Coupon | null;
  promotions?: Promotion[];
}`,
      replace: `  onClearCart?: () => void;
  onApplyCoupon?: (code: string) => Promise<{ success: boolean; message?: string; coupon?: Coupon }>;
  businessInfo?: LandingHeaderConfigData['businessInfo'] | null;
  paymentSettings?: PaymentSettings | null;
  planContext?: PricingContext;
  channel?: CanalPedido;
  origin?: string;
  appliedCoupon?: Coupon | null;
  promotions?: Promotion[];
}`
    },
    {
      label: 'Desestructurar paymentSettings, cargar promociones de checkout y mantener borrador de orden (orderDraft) sincronizado',
      find: `export function PublicMenuChatWidget({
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
}: PublicMenuChatWidgetProps) {
  const firestore = useFirestore();
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<LocalMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);`,
      replace: `interface ChatOrderDraft {
  customerName?: string;
  customerPhone?: string;
  tipoEntrega?: TipoEntrega;
  customerAddress?: string;
  paymentMethod?: string;
  notes?: string;
}

export function PublicMenuChatWidget({
  businessId,
  isPreview = false,
  products = [],
  cartItems = [],
  onAddToCart,
  onClearCart,
  onApplyCoupon,
  businessInfo = null,
  paymentSettings = null,
  planContext,
  channel = 'domicilio',
  origin = 'web',
  appliedCoupon = null,
  promotions = [],
}: PublicMenuChatWidgetProps) {
  const firestore = useFirestore();
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<LocalMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [orderDraft, setOrderDraft] = useState<ChatOrderDraft>({});
  const [checkoutPromotions, setCheckoutPromotions] = useState<Promotion[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen || !businessId || isPreview) return;
    promotionService
      .getActivePromotions(businessId)
      .then((active) => setCheckoutPromotions(active.filter((p) => p.showInCheckout)))
      .catch(() => setCheckoutPromotions([]));
  }, [isOpen, businessId, isPreview]);

  const effectiveCheckoutPromotions = checkoutPromotions.length > 0 ? checkoutPromotions : promotions;`
    },
    {
      label: 'Sincronizar flujo de handleSend con motor único de cálculo, resumen pre-pago obligatorio y estado persistente del pedido',
      find: `      const serializedCart = cartItems.map(item => ({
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
          const waNotify = orderResult.whatsappNotification;

          let waStatusLine = '';
          if (waNotify.mode === 'ycloud_sent' && waNotify.sent) {
            waStatusLine = '📲 Tu pedido fue **enviado automáticamente al WhatsApp del negocio** y tu carrito ha sido vaciado.';
          } else if (waNotify.mode === 'manual' && waNotify.whatsappUrl) {
            try {
              window.open(waNotify.whatsappUrl, '_blank', 'noopener,noreferrer');
            } catch (e) {}
            botMessage.whatsappAction = {
              url: waNotify.whatsappUrl,
              label: 'Enviar pedido por WhatsApp',
            };
            waStatusLine = waNotify.error
              ? '⚠️ El pedido quedó guardado, pero el envío automático por WhatsApp falló. Usa el botón de abajo para enviarlo manualmente al negocio:'
              : '📲 Tu pedido quedó guardado y tu carrito se vació. Si WhatsApp no se abrió automáticamente, pulsa el botón de abajo para enviarlo al negocio:';
          } else {
            waStatusLine = 'ℹ️ Tu pedido quedó guardado en Gestión de Pedidos, pero este negocio no tiene un número de WhatsApp configurado para notificarlo.';
          }

          botMessage.content = \`✅ ¡Pedido registrado con éxito! (**#\${shortId}**)\\n\\n• **Cliente:** \${orderResult.orderData.customerName}\\n• **Entrega:** \${orderResult.orderData.customerAddress}\\n• **Total:** \${formatChatCurrency(orderResult.total)}\\n\\n\${waStatusLine}\`;
          toast({
            title: '¡Pedido registrado!',
            description: waNotify.sent
              ? \`Pedido #\${shortId} enviado automáticamente al WhatsApp del negocio.\`
              : \`Pedido #\${shortId} guardado en el sistema.\`,
          });
        } else {
          botMessage.content = \`⚠️ No pude finalizar tu pedido todavía: \${orderResult.message}\`;
        }
      }`,
      replace: `      const serializedCart = cartItems.map(item => ({
        productId: item.id,
        name: item.name,
        quantity: item.quantity,
        unitPrice: item.appliedPromotion?.discountedPrice ?? item.price,
      }));
      const enabledPaymentOptions = getEnabledPaymentMethods(paymentSettings);

      const result = await publicMenuChatbotFlow({
        businessId,
        question: userMsg,
        sessionId,
        history: chatHistory,
        channel,
        cartItems: serializedCart,
        enabledPaymentMethods: enabledPaymentOptions.map((m) => m.label),
        appliedCouponCode: appliedCoupon?.codigo,
      });

      const botMessage: LocalMessage = { role: 'model', content: result.answer, timestamp: new Date() };
      let effectiveCartItems: CartItem[] = [...cartItems];
      let effectiveAppliedCoupon: Coupon | null = appliedCoupon;
      let cartOrCouponChanged = false;

      // 1. ACCIÓN REAL: AGREGAR AL CARRITO DE LA UI
      if (result.cartAction?.type === 'add' && !isPreview) {
        const targetProduct = products.find(p =>
          p.id === result.cartAction?.productId ||
          p.name.toLowerCase().trim() === result.cartAction?.productId.toLowerCase().trim()
        );
        const qty = Math.max(1, result.cartAction.quantity || 1);

        if (targetProduct && onAddToCart) {
          onAddToCart(targetProduct, qty);
          cartOrCouponChanged = true;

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

      // 2. Lógica de Cupones Transaccional (sincronizada con la base del motor de pedidos)
      let couponJustApplied = false;
      if (result.detectedCouponCode && onApplyCoupon) {
        const couponResult = await onApplyCoupon(result.detectedCouponCode);
        if (couponResult.success) {
          couponJustApplied = true;
          cartOrCouponChanged = true;
          if (couponResult.coupon) {
            effectiveAppliedCoupon = couponResult.coupon;
          }
          botMessage.content += \`\\n\\n✅ ¡Cupón **\${result.detectedCouponCode}** aplicado con éxito al carrito!\`;
        } else {
          botMessage.content += \`\\n\\n⚠️ No pude aplicar el cupón **\${result.detectedCouponCode}**: \${couponResult.message}\`;
        }
      }

      // 3. SINCRONIZACIÓN DE BORRADOR Y RESUMEN / CREACIÓN REAL DE PEDIDO
      const directPaymentMatch = resolvePaymentMethodKey(userMsg, paymentSettings);
      const mergedDraft: ChatOrderDraft = {
        ...orderDraft,
        ...(result.orderAction?.customerName ? { customerName: result.orderAction.customerName } : {}),
        ...(result.orderAction?.customerPhone ? { customerPhone: result.orderAction.customerPhone } : {}),
        ...(result.orderAction?.tipoEntrega ? { tipoEntrega: result.orderAction.tipoEntrega } : {}),
        ...(result.orderAction?.customerAddress ? { customerAddress: result.orderAction.customerAddress } : {}),
        ...(result.orderAction?.paymentMethod ? { paymentMethod: result.orderAction.paymentMethod } : {}),
        ...(result.orderAction?.notes ? { notes: result.orderAction.notes } : {}),
        ...(!result.orderAction?.paymentMethod && directPaymentMatch ? { paymentMethod: directPaymentMatch.label } : {}),
      };

      const deliveryChanged = Boolean(result.orderAction?.tipoEntrega && result.orderAction.tipoEntrega !== orderDraft.tipoEntrega);
      setOrderDraft(mergedDraft);

      const hasCustomerBasics =
        Boolean(mergedDraft.customerName && mergedDraft.customerName.trim().length >= 2) &&
        Boolean(mergedDraft.customerPhone && mergedDraft.customerPhone.replace(/\\D/g, '').length >= 7) &&
        Boolean(mergedDraft.tipoEntrega) &&
        (mergedDraft.tipoEntrega === 'recoger_en_tienda' || Boolean(mergedDraft.customerAddress && mergedDraft.customerAddress.trim().length >= 3));

      const hasValidPayment =
        enabledPaymentOptions.length === 0
          ? Boolean(mergedDraft.paymentMethod?.trim())
          : Boolean(resolvePaymentMethodKey(mergedDraft.paymentMethod, paymentSettings));

      const shouldAttemptOrderCreate =
        !isPreview &&
        effectiveCartItems.length > 0 &&
        ((result.orderAction?.type === 'create_order' && (!mergedDraft.paymentMethod ? false : true)) ||
          (hasCustomerBasics && hasValidPayment));

      const shouldShowPrePaymentSummary =
        !isPreview &&
        effectiveCartItems.length > 0 &&
        !shouldAttemptOrderCreate &&
        (hasCustomerBasics || couponJustApplied || deliveryChanged || (cartOrCouponChanged && Boolean(mergedDraft.tipoEntrega)));

      if (shouldShowPrePaymentSummary) {
        const quote = calculateChatOrderSummary({
          cartItems: effectiveCartItems,
          tipoEntrega: mergedDraft.tipoEntrega || 'domicilio',
          businessInfo,
          planContext,
          origin,
          appliedCoupon: effectiveAppliedCoupon,
          promotions: effectiveCheckoutPromotions,
        });
        const deterministicSummary = formatChatOrderBreakdownText(
          quote,
          mergedDraft.tipoEntrega || 'domicilio',
          hasCustomerBasics ? enabledPaymentOptions : []
        );
        const prefix = couponJustApplied
          ? \`✅ ¡Cupón **\${effectiveAppliedCoupon?.codigo || result.detectedCouponCode}** aplicado al carrito!\\n\\n\`
          : '';
        const deliveryMissingNote = !hasCustomerBasics
          ? '\\n\\nPara continuar, confírmame por favor tu nombre completo, teléfono y si es entrega a domicilio (con dirección) o recoger en tienda.'
          : '';
        botMessage.content = \`\${prefix}\${deterministicSummary}\${deliveryMissingNote}\`;
      } else if (shouldAttemptOrderCreate || (result.orderAction?.type === 'create_order' && !isPreview)) {
        const orderResult = await createChatOrder({
          firestore,
          businessId,
          cartItems: effectiveCartItems,
          customerName: mergedDraft.customerName,
          customerPhone: mergedDraft.customerPhone,
          tipoEntrega: mergedDraft.tipoEntrega,
          customerAddress: mergedDraft.customerAddress,
          paymentMethod: mergedDraft.paymentMethod,
          notes: mergedDraft.notes,
          businessInfo,
          planContext,
          origin,
          appliedCoupon: effectiveAppliedCoupon,
          promotions: effectiveCheckoutPromotions,
          paymentSettings,
        });

        if (orderResult.success) {
          onClearCart?.();
          setOrderDraft({});
          effectiveCartItems = [];
          const shortId = orderResult.orderId.slice(-7).toUpperCase();
          const waNotify = orderResult.whatsappNotification;

          let waStatusLine = '';
          if (waNotify.mode === 'ycloud_sent' && waNotify.sent) {
            waStatusLine = '📲 Tu pedido fue **enviado automáticamente al WhatsApp del negocio** y tu carrito ha sido vaciado.';
          } else if (waNotify.mode === 'manual' && waNotify.whatsappUrl) {
            try {
              window.open(waNotify.whatsappUrl, '_blank', 'noopener,noreferrer');
            } catch (e) {}
            botMessage.whatsappAction = {
              url: waNotify.whatsappUrl,
              label: 'Enviar pedido por WhatsApp',
            };
            waStatusLine = waNotify.error
              ? '⚠️ El pedido quedó guardado, pero el envío automático por WhatsApp falló. Usa el botón de abajo para enviarlo manualmente al negocio:'
              : '📲 Tu pedido quedó guardado y tu carrito se vació. Si WhatsApp no se abrió automáticamente, pulsa el botón de abajo para enviarlo al negocio:';
          } else {
            waStatusLine = 'ℹ️ Tu pedido quedó guardado en Gestión de Pedidos, pero este negocio no tiene un número de WhatsApp configurado para notificarlo.';
          }

          botMessage.content = \`✅ ¡Pedido registrado con éxito! (**#\${shortId}**)\\n\\n• **Cliente:** \${orderResult.orderData.customerName}\\n• **Entrega:** \${orderResult.orderData.customerAddress}\\n• **Subtotal productos:** \${formatChatCurrency(orderResult.orderData.subtotal)}\\n• **Descuento:** -\${formatChatCurrency(orderResult.orderData.discountAmount)}\\n• **Envío:** \${formatChatCurrency(orderResult.orderData.deliveryFee)}\\n• **Tarifa de servicio:** \${formatChatCurrency(orderResult.orderData.serviceFee ?? 0)}\\n• **IVA:** \${formatChatCurrency(orderResult.orderData.vatAmount)}\\n• **Total:** \${formatChatCurrency(orderResult.total)}\\n\\n\${waStatusLine}\`;
          toast({
            title: '¡Pedido registrado!',
            description: waNotify.sent
              ? \`Pedido #\${shortId} enviado automáticamente al WhatsApp del negocio.\`
              : \`Pedido #\${shortId} guardado en el sistema.\`,
          });
        } else if (effectiveCartItems.length > 0 && hasCustomerBasics) {
          const quote = calculateChatOrderSummary({
            cartItems: effectiveCartItems,
            tipoEntrega: mergedDraft.tipoEntrega || 'domicilio',
            businessInfo,
            planContext,
            origin,
            appliedCoupon: effectiveAppliedCoupon,
            promotions: effectiveCheckoutPromotions,
          });
          botMessage.content = \`\${formatChatOrderBreakdownText(quote, mergedDraft.tipoEntrega || 'domicilio', enabledPaymentOptions)}\\n\\n⚠️ \${orderResult.message}\`;
        } else {
          botMessage.content = \`⚠️ No pude finalizar tu pedido todavía: \${orderResult.message}\`;
        }
      }`
    }
  ]);
  filesToWrite.push({ file, updated });
}

// 5. src/app/(public)/catalog/[businessId]/page.tsx — Sincronizar base de validación de cupón en chat y pasar paymentSettings
{
  const file = 'src/app/(public)/catalog/[businessId]/page.tsx';
  ensureBackup(file);
  const updated = replaceExact(file, [
    {
      label: 'Importar computeOrderSubtotalForCoupons para que handleApplyCouponFromChat use exactamente la misma base que PurchaseModal',
      find: `import { getVisibleCatalogCoupons } from '@/actions/public-coupons';`,
      replace: `import { getVisibleCatalogCoupons } from '@/actions/public-coupons';
import { computeOrderSubtotalForCoupons } from '@/services/chat-order-service';`
    },
    {
      label: 'Calcular subtotal en handleApplyCouponFromChat igual que PurchaseModal y retornar coupon aplicado',
      find: `    const handleApplyCouponFromChat = async (code: string): Promise<{ success: boolean, message?: string }> => {
        if (!pageData.resolvedBusinessId) return { success: false, message: 'Identidad del negocio no resuelta.' };
        
        const subtotal = cartItems.reduce((sum, item) => {
            const unitPrice = item.appliedPromotion?.discountedPrice ?? item.price;
            return sum + (unitPrice * item.quantity);
        }, 0);

        try {
            const result = await couponService.validateCoupon(pageData.resolvedBusinessId, code, subtotal);
            if (result.success && result.coupon) {
                setAppliedCoupon(result.coupon);
                return { success: true };
            }
            return { success: false, message: result.error };
        } catch (e) {
            return { success: false, message: 'Error técnico al validar cupón.' };
        }
    };`,
      replace: `    const handleApplyCouponFromChat = async (code: string): Promise<{ success: boolean; message?: string; coupon?: Coupon }> => {
        if (!pageData.resolvedBusinessId) return { success: false, message: 'Identidad del negocio no resuelta.' };
        
        const subtotal = computeOrderSubtotalForCoupons(cartItems, pricingContext);

        try {
            const result = await couponService.validateCoupon(pageData.resolvedBusinessId, code, subtotal);
            if (result.success && result.coupon) {
                setAppliedCoupon(result.coupon);
                return { success: true, coupon: result.coupon };
            }
            return { success: false, message: result.error };
        } catch (e) {
            return { success: false, message: 'Error técnico al validar cupón.' };
        }
    };`
    },
    {
      label: 'Pasar paymentSettings={pageData.paymentSettings} a PublicMenuChatWidget',
      find: `                businessInfo={pageData.headerConfig?.businessInfo || null}
                planContext={pricingContext}`,
      replace: `                businessInfo={pageData.headerConfig?.businessInfo || null}
                paymentSettings={pageData.paymentSettings}
                planContext={pricingContext}`
    }
  ]);
  filesToWrite.push({ file, updated });
}

console.log('\n=== APLICANDO CAMBIOS QUIRÚRGICOS ===');
for (const { file, updated } of filesToWrite) {
  fs.writeFileSync(file, updated, 'utf8');
  console.log(`💾 Guardado: ${file}`);
}

console.log('\n=== VERIFICACIÓN MÓDULOS INTOCABLES (diff = 0) ===');
const untouchedDiff = execSync(
  'git diff -- src/components/catalogo/purchase-modal.tsx src/components/catalogo/cart-drawer.tsx src/components/pedidos/ViewOrderDialog.tsx "src/app/(dashboard)/dashboard/pedidos" "src/app/(dashboard)/dashboard/pos" src/services/coupon-service.ts src/constants/pricingPlans.ts',
  { encoding: 'utf8' }
);
console.log(untouchedDiff ? '❌ ALERTA DIFF:\n' + untouchedDiff : '✅ Checkout manual, Gestión de Pedidos, POS, coupon-service y pricingPlans intactos (diff = 0).');

console.log('\n=== VERIFICACIÓN NO USO DE any EN ARCHIVOS NUEVOS/MODIFICADOS DEL MOTOR ===');
const checkAny = fs.readFileSync('src/services/chat-order-service.ts', 'utf8');
console.log('chat-order-service.ts contiene ": any":', /:\s*any\b/.test(checkAny));

console.log('\n=== DIFF DE ARCHIVOS MODIFICADOS ===');
console.log(execSync('git diff -- ' + filesToWrite.map(f => `"${f.file}"`).join(' '), { encoding: 'utf8' }));

console.log('\n=== VERIFICACIÓN TYPESCRIPT Y BUILD ===');
execSync('npx tsc --noEmit', { stdio: 'inherit' });
console.log('✅ TypeScript OK (0 errores).');
execSync('npm run build', { stdio: 'inherit' });
console.log('✅ Build OK.');
