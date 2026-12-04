'use client';

import { collection, doc, type Firestore } from 'firebase/firestore';
import { setDocumentNonBlocking } from '@/firebase';
import { normalizePhoneNumber } from '@/lib/utils';
import { getAttribution } from '@/lib/tracking/attribution';
import { registerPublicOrderTracking } from '@/services/billing/tracking-service';
import { notifyBusinessChatOrder, type ChatWhatsAppNotificationResult } from '@/actions/chat-whatsapp-notification';
import { couponService } from '@/services/coupon-service';
import {
  calcularTarifaServicio,
  calcularPrecioCliente,
  type PricingContext,
  type CanalPedido,
} from '@/constants/pricingPlans';
import type { CartItem } from '@/models/cart';
import type { Coupon } from '@/models/coupon';
import type { Promotion } from '@/models/promotion';
import type { PaymentSettings } from '@/models/payment-settings';
import type { LandingHeaderConfigData } from '@/models/landing-page';
import type { Order, OrderItem, OrderStatus, TipoEntrega } from '@/models/order';

export interface EnabledPaymentMethodOption {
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
}

export type CreateChatOrderResult =
  | { success: true; orderId: string; total: number; orderData: Order; whatsappNotification: ChatWhatsAppNotificationResult }
  | { success: false; reason: 'empty_cart' | 'missing_fields' | 'write_error'; missingFields?: string[]; message: string };

const formatCurrencyCOP = (value: number): string =>
  new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.round(value));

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
    .replace(/[\u0300-\u036f]/g, '');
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
    discountLabel = `Cupón (${appliedCoupon.codigo})`;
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
  const vatAmount = Math.round(subtotalBeforeVat * (vatRate / 100));
  const deliveryFee = effectiveDelivery === 'domicilio' ? (businessInfo?.deliveryFee ?? 0) : 0;
  const total = subtotalBeforeVat + vatAmount + deliveryFee + serviceFee;

  const orderItems: OrderItem[] = cartItems.map((item) => {
    const basePrice = item.basePrice ?? item.price;
    const itemUnitPrice = item.appliedPromotion?.discountedPrice ?? basePrice;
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
    lines.push(`- ${item.quantity} × ${item.productName}: ${formatCurrencyCOP(item.subtotal)}`);
  }

  lines.push('');
  lines.push(`- Producto: **${formatCurrencyCOP(summary.subtotalProducts)}**`);

  if (summary.discountAmount > 0) {
    lines.push(`- Descuento (${summary.discountLabel}): **-${formatCurrencyCOP(summary.discountAmount)}**`);
  }
  if (summary.packagingCost > 0) {
    lines.push(`- Empaque: **${formatCurrencyCOP(summary.packagingCost)}**`);
  }
  if (summary.vatAmount > 0) {
    lines.push(`- IVA (${summary.vatRate}%): **${formatCurrencyCOP(summary.vatAmount)}**`);
  }
  const subtotalWithVat = (summary.subtotalProducts - summary.discountAmount + summary.packagingCost) + summary.vatAmount;
  lines.push(`- Subtotal: **${formatCurrencyCOP(subtotalWithVat)}**`);

  if (tipoEntrega === 'recoger_en_tienda') {
    lines.push('- Envío: **Gratis (recoger en tienda)**');
  } else {
    lines.push(`- Envío: **${summary.deliveryFee > 0 ? formatCurrencyCOP(summary.deliveryFee) : 'Gratis'}**`);
  }
  if (summary.serviceFee > 0) {
    lines.push(`- Tarifa de servicio: **${formatCurrencyCOP(summary.serviceFee)}**`);
  }

  lines.push(`- **TOTAL: ${formatCurrencyCOP(summary.total)}**`);

  if (enabledPaymentMethods.length > 0) {
    lines.push('');
    lines.push(`¿Con qué método de pago deseas confirmar tu pedido? Opciones disponibles: **${enabledPaymentMethods.map((m) => m.label).join(', ')}**.`);
  }

  return lines.join('\n');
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
  const phoneDigits = cleanPhone.replace(/\D/g, '');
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
    missingFields.push(`método de pago (${enabledMethods.map((m) => m.label).join(', ')})`);
  }

  if (missingFields.length > 0) {
    return {
      success: false,
      reason: 'missing_fields',
      missingFields,
      message: `Para finalizar tu pedido aún necesito que me confirmes: ${missingFields.join(', ')}.`,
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

    const ordersCollectionRef = collection(firestore, `businesses/${businessId}/orders`);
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
}
