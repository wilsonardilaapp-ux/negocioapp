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
  | { success: true; orderId: string; total: number; orderData: Order; whatsappNotification: ChatWhatsAppNotificationResult }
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
  const phoneDigits = cleanPhone.replace(/\D/g, '');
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
      message: `Para finalizar tu pedido aún necesito que me confirmes: ${missingFields.join(', ')}.`,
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
        discountLabel = `Cupón (${appliedCoupon.codigo})`;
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

    const ordersCollectionRef = collection(firestore, `businesses/${businessId}/orders`);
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
}
