'use server';

/**
 * @fileOverview Helper aislado exclusivo del Asistente Virtual del catálogo
 * para notificar pedidos al WhatsApp del negocio:
 * - Si el negocio tiene YCloud activo y completo -> envía automáticamente desde servidor.
 * - Si no tiene YCloud, está desactivado, incompleto o falla -> retorna URL wa.me prellenada.
 */

import { getAdminFirestore } from '@/firebase/server-init';
import { normalizePhoneNumber } from '@/lib/utils';
import { YCloudProvider } from '@/services/providers/ycloud-provider';
import type { ChatbotConfig } from '@/models/chatbot-config';
import type { Order } from '@/models/order';

export interface NotifyBusinessChatOrderInput {
  businessId: string;
  orderId: string;
  businessPhoneFallback?: string | null;
}

export interface ChatWhatsAppNotificationResult {
  mode: 'ycloud_sent' | 'manual' | 'no_phone';
  sent: boolean;
  whatsappUrl?: string;
  error?: string;
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  nequi: 'Nequi',
  bancolombia: 'Bancolombia',
  daviplata: 'Daviplata',
  breB: 'Bre-B',
  pagoContraEntrega: 'Pago contra entrega',
};

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.round(value));

function buildChatOrderWhatsAppSummary(order: Order, vatRate?: number): string {
  const separator = '━━━━━━━━━━━━━━━━━━━━';
  const subSeparator = '────────────────────';

  const emoScooter = '\uD83D\uDEF5';
  const emoStore = '\uD83C\uDFEC';
  const emoUser = '\uD83D\uDC64';
  const emoPhone = '\uD83D\uDCF1';
  const emoPin = '\uD83D\uDCCD';
  const emoCart = '\uD83D\uDED2';
  const emoReceipt = '\uD83E\uDDFE';
  const emoMoneyBag = '\uD83D\uDCB0';
  const emoCard = '\uD83D\uDCB3';
  const emoThanks = '\uD83D\uDE4F';

  let orderSummary = '```\n';
  if (order.tipoEntrega === 'domicilio') {
    orderSummary += `${emoScooter} NUEVO PEDIDO A DOMICILIO\n`;
  } else {
    orderSummary += `${emoStore} NUEVO PEDIDO PARA ENTREGA EN SEDE\n`;
  }

  orderSummary += `${separator}\n`;
  orderSummary += `${emoUser} Cliente: ${order.customerName}\n`;
  orderSummary += `${emoPhone} WhatsApp: ${order.customerPhone}\n`;

  if (order.tipoEntrega === 'domicilio') {
    orderSummary += `${emoPin} Dirección: ${order.customerAddress || 'No especificada'}\n`;
  }

  orderSummary += `${separator}\n`;
  orderSummary += `${emoCart} PRODUCTOS\n`;

  let totalPromoSavings = 0;
  for (const item of order.items || []) {
    let itemPriceText = formatCurrency(item.unitPrice);
    if (item.appliedPromotion) {
      const orig = item.appliedPromotion.originalPrice;
      const disc = item.appliedPromotion.discountedPrice;
      const perc = Math.round((1 - disc / orig) * 100);
      itemPriceText = `~${formatCurrency(orig)}~ ${formatCurrency(disc)} (-${perc}%)`;
      totalPromoSavings += (orig - disc) * item.quantity;
    }
    orderSummary += `- ${item.quantity} \u00D7 ${item.productName}\n  ${itemPriceText.padStart(12)}\n`;
  }

  const paymentLabel = PAYMENT_METHOD_LABELS[order.paymentMethod] ?? order.paymentMethod;
  const subtotalWithVat = (order.subtotal - (order.discountAmount || 0) + (order.packagingCost || 0)) + (order.vatAmount || 0);

  orderSummary += `${separator}\n`;
  orderSummary += `${emoReceipt} RESUMEN DE LA COMPRA\n`;
  orderSummary += `Producto:          ${formatCurrency(order.subtotal).padStart(12)}\n`;

  if (order.discountAmount > 0) {
    orderSummary += `${((order.discountLabel || 'Descuento') + ':').padEnd(19)}-${formatCurrency(order.discountAmount).padStart(12)}\n`;
  }

  if (totalPromoSavings > 0) {
    orderSummary += `\uD83C\uDF89 Ahorraste:   ${formatCurrency(totalPromoSavings).padStart(12)}\n`;
  }

  if (order.packagingCost > 0) {
    orderSummary += `Empaque:           ${formatCurrency(order.packagingCost).padStart(12)}\n`;
  }

  if (order.vatAmount > 0) {
    const vatLabel = vatRate ? `IVA (${vatRate}%):` : 'IVA:';
    orderSummary += `${vatLabel.padEnd(19)}${formatCurrency(order.vatAmount).padStart(12)}\n`;
  }

  orderSummary += `Subtotal:          ${formatCurrency(subtotalWithVat).padStart(12)}\n`;
  orderSummary += `Envío:             ${order.tipoEntrega === 'domicilio' ? formatCurrency(order.deliveryFee).padStart(12) : 'Gratis'.padStart(12)}\n`;

  if ((order.serviceFee ?? 0) > 0) {
    orderSummary += `Tarifa de servicio:${formatCurrency(order.serviceFee || 0).padStart(12)}\n`;
  }

  orderSummary += `${subSeparator}\n`;
  orderSummary += `${emoMoneyBag} TOTAL:          ${formatCurrency(order.total).padStart(12)}\n`;
  orderSummary += `${emoCard} Método de pago:\n${paymentLabel}\n`;
  orderSummary += `${separator}\n`;

  const finalStatusMsg =
    order.tipoEntrega === 'domicilio'
      ? 'Tu pedido será preparado y enviado lo antes posible.'
      : 'Tu pedido estará listo en sede muy pronto.';

  orderSummary += `${emoThanks} Gracias por tu compra.\n${finalStatusMsg}\n` + '```';
  return orderSummary;
}

export async function notifyBusinessChatOrder(
  input: NotifyBusinessChatOrderInput
): Promise<ChatWhatsAppNotificationResult> {
  const { businessId, orderId, businessPhoneFallback } = input;
  if (!businessId || !orderId) {
    return { mode: 'no_phone', sent: false, error: 'Faltan identificadores de negocio u orden.' };
  }

  try {
    const db = await getAdminFirestore();
    const [configSnap, orderSnap, catalogSnap, businessSnap] = await Promise.all([
      db.doc(`businesses/${businessId}/chatbotConfig/main`).get(),
      db.doc(`businesses/${businessId}/orders/${orderId}`).get(),
      db.doc(`businesses/${businessId}/publicData/catalog`).get(),
      db.doc(`businesses/${businessId}`).get(),
    ]);

    if (!orderSnap.exists) {
      console.error(`[ChatWhatsAppNotification] Orden no encontrada: ${orderId}`);
      return { mode: 'no_phone', sent: false, error: 'Pedido no encontrado.' };
    }

    const config = configSnap.exists ? (configSnap.data() as Partial<ChatbotConfig>) : undefined;
    const order = { ...(orderSnap.data() as Order), id: orderSnap.id };
    const catalogData = catalogSnap.exists ? catalogSnap.data() : undefined;
    const businessData = businessSnap.exists ? businessSnap.data() : undefined;

    const catalogPhone = catalogData?.headerConfig?.businessInfo?.phone;
    const vatRate = catalogData?.headerConfig?.businessInfo?.vatRate;

    const rawBusinessPhone =
      catalogPhone ||
      businessPhoneFallback ||
      config?.whatsApp?.number ||
      businessData?.phone ||
      config?.yCloud?.phoneNumber ||
      '';

    const cleanBusinessPhone = normalizePhoneNumber(rawBusinessPhone);
    if (!cleanBusinessPhone || cleanBusinessPhone.length < 7) {
      console.warn(`[ChatWhatsAppNotification] Negocio ${businessId} sin teléfono WhatsApp configurado.`);
      return {
        mode: 'no_phone',
        sent: false,
        error: 'El negocio no tiene un número de WhatsApp configurado.',
      };
    }

    const orderSummary = buildChatOrderWhatsAppSummary(order, vatRate);
    const manualWhatsappUrl = `https://api.whatsapp.com/send?phone=${cleanBusinessPhone}&text=${encodeURIComponent(orderSummary)}`;

    const isYCloudActiveAndComplete =
      config?.provider === 'ycloud' &&
      Boolean(config?.yCloud?.apiKey?.trim()) &&
      Boolean(config?.yCloud?.wabaId?.trim()) &&
      Boolean(config?.yCloud?.phoneNumber?.trim());

    if (isYCloudActiveAndComplete && config?.yCloud) {
      try {
        const provider = new YCloudProvider(config.yCloud.apiKey.trim(), config.yCloud.phoneNumber.trim());
        const sendResult = await provider.sendMessage(cleanBusinessPhone, orderSummary);

        if (sendResult.success) {
          console.log(`[ChatWhatsAppNotification] [OK] Pedido ${orderId} enviado vía YCloud al negocio ${businessId}`);
          return { mode: 'ycloud_sent', sent: true };
        }

        console.error(`[ChatWhatsAppNotification] [ERROR] Falló YCloud para pedido ${orderId}: ${sendResult.error}`);
        return {
          mode: 'manual',
          sent: false,
          whatsappUrl: manualWhatsappUrl,
          error: sendResult.error || 'Error enviando por YCloud',
        };
      } catch (err: any) {
        console.error(`[ChatWhatsAppNotification] [ERROR] Excepción YCloud para pedido ${orderId}:`, err?.message || err);
        return {
          mode: 'manual',
          sent: false,
          whatsappUrl: manualWhatsappUrl,
          error: err?.message || 'Error enviando por YCloud',
        };
      }
    }

    return {
      mode: 'manual',
      sent: false,
      whatsappUrl: manualWhatsappUrl,
    };
  } catch (error: any) {
    console.error('[ChatWhatsAppNotification] Error crítico:', error?.message || error);
    return {
      mode: 'no_phone',
      sent: false,
      error: error?.message || 'Error inesperado al preparar notificación WhatsApp',
    };
  }
}
