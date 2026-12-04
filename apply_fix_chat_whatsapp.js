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

// 1. ARCHIVO NUEVO AISLADO: src/actions/chat-whatsapp-notification.ts
const newActionCode = `'use server';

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
  }).format(value);

function buildChatOrderWhatsAppSummary(order: Order, vatRate?: number): string {
  const separator = '━━━━━━━━━━━━━━━━━━━━';
  const subSeparator = '────────────────────';

  const emoScooter = '\\uD83D\\uDEF5';
  const emoStore = '\\uD83C\\uDFEC';
  const emoUser = '\\uD83D\\uDC64';
  const emoPhone = '\\uD83D\\uDCF1';
  const emoPin = '\\uD83D\\uDCCD';
  const emoCart = '\\uD83D\\uDED2';
  const emoReceipt = '\\uD83E\\uDDFE';
  const emoMoneyBag = '\\uD83D\\uDCB0';
  const emoCard = '\\uD83D\\uDCB3';
  const emoThanks = '\\uD83D\\uDE4F';

  let orderSummary = '\`\`\`\\n';
  if (order.tipoEntrega === 'domicilio') {
    orderSummary += \`\${emoScooter} NUEVO PEDIDO A DOMICILIO\\n\`;
  } else {
    orderSummary += \`\${emoStore} NUEVO PEDIDO PARA ENTREGA EN SEDE\\n\`;
  }

  orderSummary += \`\${separator}\\n\`;
  orderSummary += \`\${emoUser} Cliente: \${order.customerName}\\n\`;
  orderSummary += \`\${emoPhone} WhatsApp: \${order.customerPhone}\\n\`;

  if (order.tipoEntrega === 'domicilio') {
    orderSummary += \`\${emoPin} Dirección: \${order.customerAddress || 'No especificada'}\\n\`;
  }

  orderSummary += \`\${separator}\\n\`;
  orderSummary += \`\${emoCart} PRODUCTOS\\n\`;

  let totalPromoSavings = 0;
  for (const item of order.items || []) {
    let itemPriceText = formatCurrency(item.unitPrice);
    if (item.appliedPromotion) {
      const orig = item.appliedPromotion.originalPrice;
      const disc = item.appliedPromotion.discountedPrice;
      const perc = Math.round((1 - disc / orig) * 100);
      itemPriceText = \`~\${formatCurrency(orig)}~ \${formatCurrency(disc)} (-\${perc}%)\`;
      totalPromoSavings += (orig - disc) * item.quantity;
    }
    orderSummary += \`- \${item.quantity} \\u00D7 \${item.productName}\\n  \${itemPriceText.padStart(12)}\\n\`;
  }

  const paymentLabel = PAYMENT_METHOD_LABELS[order.paymentMethod] ?? order.paymentMethod;

  orderSummary += \`\${separator}\\n\`;
  orderSummary += \`\${emoReceipt} RESUMEN DE LA COMPRA\\n\`;
  orderSummary += \`Subtotal:      \${formatCurrency(order.subtotal).padStart(12)}\\n\`;

  if (order.discountAmount > 0) {
    orderSummary += \`\${((order.discountLabel || 'Descuento') + ':').padEnd(14)}-\${formatCurrency(order.discountAmount).padStart(12)}\\n\`;
  }

  if (totalPromoSavings > 0) {
    orderSummary += \`🎉 Ahorraste:   \${formatCurrency(totalPromoSavings).padStart(12)}\\n\`;
  }

  if (order.packagingCost > 0) {
    orderSummary += \`Empaque:       \${formatCurrency(order.packagingCost).padStart(12)}\\n\`;
  }

  orderSummary += \`Envío:         \${order.tipoEntrega === 'domicilio' ? formatCurrency(order.deliveryFee).padStart(12) : 'Gratis'.padStart(12)}\\n\`;

  if ((order.serviceFee ?? 0) > 0) {
    orderSummary += \`Tarifa de servicio: \${formatCurrency(order.serviceFee || 0).padStart(8)}\\n\`;
  }

  if (order.vatAmount > 0) {
    const vatLabel = vatRate ? \`IVA (\${vatRate}%):\` : 'IVA:';
    orderSummary += \`\${vatLabel.padEnd(15)}\${formatCurrency(order.vatAmount).padStart(12)}\\n\`;
  }

  orderSummary += \`\${subSeparator}\\n\`;
  orderSummary += \`\${emoMoneyBag} TOTAL:      \${formatCurrency(order.total).padStart(12)}\\n\`;
  orderSummary += \`\${emoCard} Método de pago:\\n\${paymentLabel}\\n\`;
  orderSummary += \`\${separator}\\n\`;

  const finalStatusMsg =
    order.tipoEntrega === 'domicilio'
      ? 'Tu pedido será preparado y enviado lo antes posible.'
      : 'Tu pedido estará listo en sede muy pronto.';

  orderSummary += \`\${emoThanks} Gracias por tu compra.\\n\${finalStatusMsg}\\n\` + '\`\`\`';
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
      db.doc(\`businesses/\${businessId}/chatbotConfig/main\`).get(),
      db.doc(\`businesses/\${businessId}/orders/\${orderId}\`).get(),
      db.doc(\`businesses/\${businessId}/publicData/catalog\`).get(),
      db.doc(\`businesses/\${businessId}\`).get(),
    ]);

    if (!orderSnap.exists) {
      console.error(\`[ChatWhatsAppNotification] Orden no encontrada: \${orderId}\`);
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
      console.warn(\`[ChatWhatsAppNotification] Negocio \${businessId} sin teléfono WhatsApp configurado.\`);
      return {
        mode: 'no_phone',
        sent: false,
        error: 'El negocio no tiene un número de WhatsApp configurado.',
      };
    }

    const orderSummary = buildChatOrderWhatsAppSummary(order, vatRate);
    const manualWhatsappUrl = \`https://wa.me/\${cleanBusinessPhone}?text=\${encodeURIComponent(orderSummary)}\`;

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
          console.log(\`[ChatWhatsAppNotification] ✅ Pedido \${orderId} enviado vía YCloud al negocio \${businessId}\`);
          return { mode: 'ycloud_sent', sent: true };
        }

        console.error(\`[ChatWhatsAppNotification] ❌ Falló YCloud para pedido \${orderId}: \${sendResult.error}\`);
        return {
          mode: 'manual',
          sent: false,
          whatsappUrl: manualWhatsappUrl,
          error: sendResult.error || 'Error enviando por YCloud',
        };
      } catch (err: any) {
        console.error(\`[ChatWhatsAppNotification] ❌ Excepción YCloud para pedido \${orderId}:\`, err?.message || err);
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
`;

const filesToWrite = [];

// 2. src/services/chat-order-service.ts
{
  const file = 'src/services/chat-order-service.ts';
  ensureBackup(file);
  const updated = replaceExact(file, [
    {
      label: 'Reemplazar import sendOrderConfirmation por notifyBusinessChatOrder',
      find: `import { sendOrderConfirmation } from '@/actions/order-notifications';`,
      replace: `import { notifyBusinessChatOrder, type ChatWhatsAppNotificationResult } from '@/actions/chat-whatsapp-notification';`
    },
    {
      label: 'Incluir whatsappNotification en CreateChatOrderResult',
      find: `export type CreateChatOrderResult =
  | { success: true; orderId: string; total: number; orderData: Order }
  | { success: false; reason: 'empty_cart' | 'missing_fields' | 'write_error'; missingFields?: string[]; message: string };`,
      replace: `export type CreateChatOrderResult =
  | { success: true; orderId: string; total: number; orderData: Order; whatsappNotification: ChatWhatsAppNotificationResult }
  | { success: false; reason: 'empty_cart' | 'missing_fields' | 'write_error'; missingFields?: string[]; message: string };`
    },
    {
      label: 'Invocar notifyBusinessChatOrder (YCloud automático o fallback wa.me) sin impedir el guardado',
      find: `    registerPublicOrderTracking(firestore, businessId, orderData);
    sendOrderConfirmation({ businessId, orderId }).catch((e) => console.error(e?.message || e));

    return { success: true, orderId, total, orderData };`,
      replace: `    registerPublicOrderTracking(firestore, businessId, orderData);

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

    return { success: true, orderId, total, orderData, whatsappNotification };`
    }
  ]);
  filesToWrite.push({ file, updated });
}

// 3. src/models/public-menu-chatbot.ts
{
  const file = 'src/models/public-menu-chatbot.ts';
  ensureBackup(file);
  const updated = replaceExact(file, [
    {
      label: 'Agregar whatsappAction opcional a LocalMessage',
      find: `  // Metadata para acciones interactivas
  suggestionData?: {
    originalProductId: string;
    suggestedProductId: string;
    reason: string;
    ruleId: string | null;
  };
}`,
      replace: `  // Metadata para acciones interactivas
  suggestionData?: {
    originalProductId: string;
    suggestedProductId: string;
    reason: string;
    ruleId: string | null;
  };
  whatsappAction?: {
    url: string;
    label: string;
  };
}`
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
      label: 'Manejar resultado real YCloud vs wa.me manual en confirmación de pedido del chatbot',
      find: `        if (orderResult.success) {
          onClearCart?.();
          effectiveCartItems = [];
          const shortId = orderResult.orderId.slice(-7).toUpperCase();
          botMessage.content = \`✅ ¡Pedido registrado con éxito! (**#\${shortId}**)\\n\\n• **Cliente:** \${orderResult.orderData.customerName}\\n• **Entrega:** \${orderResult.orderData.customerAddress}\\n• **Total:** \${formatChatCurrency(orderResult.total)}\\n\\nTu carrito ha sido vaciado y el negocio ya recibió tu pedido.\`;
          toast({ title: '¡Pedido registrado!', description: \`Pedido #\${shortId} enviado al negocio.\` });
        } else {`,
      replace: `        if (orderResult.success) {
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
        } else {`
    },
    {
      label: 'Renderizar botón/enlace seguro Enviar pedido por WhatsApp en burbuja del bot cuando aplica modo manual',
      find: `                                {renderMessageContent(msg.content)}
                              </div>
                          </div>`,
      replace: `                                {renderMessageContent(msg.content)}
                                {msg.role === 'model' && msg.whatsappAction?.url && (
                                  <a
                                    href={msg.whatsappAction.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="mt-3 flex items-center justify-center gap-2 w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs py-2.5 px-3 shadow-sm transition-colors no-underline"
                                  >
                                    <Send className="h-3.5 w-3.5" />
                                    {msg.whatsappAction.label}
                                  </a>
                                )}
                              </div>
                          </div>`
    }
  ]);
  filesToWrite.push({ file, updated });
}

console.log('\n=== CREANDO HELPER NUEVO Y APLICANDO CAMBIOS QUIRÚRGICOS ===');
const newActionPath = 'src/actions/chat-whatsapp-notification.ts';
fs.mkdirSync(path.dirname(newActionPath), { recursive: true });
fs.writeFileSync(newActionPath, newActionCode, 'utf8');
console.log(`🆕 Creado: ${newActionPath}`);

for (const { file, updated } of filesToWrite) {
  fs.writeFileSync(file, updated, 'utf8');
  console.log(`💾 Guardado: ${file}`);
}

console.log('\n=== VERIFICACIÓN CHECKOUT MANUAL INTOCABLE (debe estar vacío) ===');
const checkoutDiff = execSync(
  'git diff -- src/components/catalogo/purchase-modal.tsx src/components/catalogo/cart-drawer.tsx src/actions/order-notifications.ts "src/app/(dashboard)/dashboard/configuracion/ycloud/page.tsx"',
  { encoding: 'utf8' }
);
console.log(checkoutDiff ? '❌ ALERTA DIFF NO VACÍO:\n' + checkoutDiff : '✅ Checkout manual y YCloud config intactos (diff = 0).');

console.log('\n=== DIFF DE ARCHIVOS DEL CHATBOT (git diff) ===');
const chatDiff = execSync('git diff -- ' + filesToWrite.map(f => `"${f.file}"`).join(' '), { encoding: 'utf8' });
console.log(chatDiff || '(sin cambios)');

console.log('\n=== VERIFICACIÓN TYPESCRIPT (npx tsc --noEmit) ===');
try {
  execSync('npx tsc --noEmit', { stdio: 'inherit' });
  console.log('✅ TypeScript OK (0 errores).');
} catch (e) {
  console.error('❌ TypeScript reportó errores.');
  process.exit(1);
}
