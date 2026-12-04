'use client';

import React, { useState, useEffect, useRef } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
import { MessageCircle, X, Send, Loader2, Sparkles, ShoppingCart, CheckCircle2, Ticket } from 'lucide-react';
import { useFirestore, useDoc, useMemoFirebase, useCollection } from '@/firebase';
import { doc, setDoc, Timestamp, increment, collection, query, where } from 'firebase/firestore';
import { publicMenuChatbotFlow } from '@/ai/flows/public-menu-chatbot-flow';
import { updateSuggestionMetrics } from '@/ai/flows/update-suggestion-metrics-flow';
import type { PublicMenuChatbotConfig, LocalMessage } from '@/models/public-menu-chatbot';
import { DEFAULT_CHATBOT_CONFIG, PUBLIC_MENU_CHATBOT_MODULE_ID } from '@/models/public-menu-chatbot';
import { cn } from '@/lib/utils';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { Module } from '@/models/module';
import type { Product } from '@/models/product';
import type { CartItem } from '@/models/cart';
import type { Coupon } from '@/models/coupon';
import type { Promotion } from '@/models/promotion';
import type { LandingHeaderConfigData } from '@/models/landing-page';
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
} from '@/services/chat-order-service';
import { motion, AnimatePresence } from 'framer-motion';
import { useToast } from '@/hooks/use-toast';

interface PublicMenuChatWidgetProps {
  businessId: string;
  isPreview?: boolean;
  products?: Product[];
  cartItems?: CartItem[];
  onAddToCart?: (product: Product, quantity: number) => void;
  onClearCart?: () => void;
  onApplyCoupon?: (code: string) => Promise<{ success: boolean; message?: string; coupon?: Coupon }>;
  businessInfo?: LandingHeaderConfigData['businessInfo'] | null;
  paymentSettings?: PaymentSettings | null;
  planContext?: PricingContext;
  channel?: CanalPedido;
  origin?: string;
  appliedCoupon?: Coupon | null;
  promotions?: Promotion[];
}

const isValidCatalogProduct = (p?: Product | null): p is Product => {
  if (!p) return false;
  const raw = p as Product & { active?: boolean; isActive?: boolean };
  if (raw.active === false || raw.isActive === false) return false;
  return (
    typeof p.id === 'string' &&
    p.id.trim().length > 0 &&
    typeof p.name === 'string' &&
    p.name.trim().length > 0 &&
    typeof p.price === 'number' &&
    Number.isFinite(p.price) &&
    p.price > 0
  );
};

const formatChatCurrency = (value: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(value);

interface ChatOrderDraft {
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

  const effectiveCheckoutPromotions = checkoutPromotions.length > 0 ? checkoutPromotions : promotions;

  const globalModuleRef = useMemoFirebase(
    () => doc(firestore, 'modules', PUBLIC_MENU_CHATBOT_MODULE_ID),
    [firestore]
  );
  const { data: globalModule } = useDoc<Module>(globalModuleRef);

  const configRef = useMemoFirebase(
    () => (businessId ? doc(firestore, `businesses/${businessId}/publicMenuChatbot`, 'main') : null), 
    [firestore, businessId]
  );
  const { data: configData } = useDoc<PublicMenuChatbotConfig>(configRef);
  const config = configData || DEFAULT_CHATBOT_CONFIG;

  useEffect(() => {
    if (isPreview) return;
    const sId = uuidv4();
    setSessionId(sId);
    setMessages([{ role: 'model', content: config.greetingMessage, timestamp: new Date() }]);
  }, [businessId, isPreview, config.greetingMessage]);

  useEffect(() => {
    if (scrollRef.current) {
      const viewport = scrollRef.current.querySelector('[data-radix-scroll-area-viewport]');
      if (viewport) viewport.scrollTop = viewport.scrollHeight;
    }
  }, [messages, isLoading]);

  const handleSend = async () => {
    if (!input.trim() || isLoading || !sessionId) return;

    const userMsg = input.trim();
    const chatHistory = messages.slice(-6).map(m => ({
      role: m.role,
      content: m.content
    }));

    setInput('');
    setMessages(prev => [...prev, { role: 'user', content: userMsg, timestamp: new Date() }]);
    setIsLoading(true);

    try {
      if (!isPreview) {
        const convRef = doc(firestore, `businesses/${businessId}/publicMenuChatbot/main/conversations`, sessionId);
        setDoc(convRef, { sessionId, updatedAt: Timestamp.now(), messagesCount: increment(1) }, { merge: true }).catch(() => {});
      }

      const serializedCart = cartItems.map(item => ({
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

          botMessage.content += `\n\n🛒 Agregado a tu carrito: **${qty} × ${targetProduct.name}** (${formatChatCurrency(finalUnitPrice)} c/u).`;
          toast({ title: 'Producto añadido al carrito', description: `${qty} × ${targetProduct.name}` });
        } else {
          botMessage.content = `⚠️ No pude agregar ese producto al carrito porque no está disponible en el catálogo actual.`;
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
          botMessage.content += `\n\n✅ ¡Cupón **${result.detectedCouponCode}** aplicado con éxito al carrito!`;
        } else {
          botMessage.content += `\n\n⚠️ No pude aplicar el cupón **${result.detectedCouponCode}**: ${couponResult.message}`;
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
        Boolean(mergedDraft.customerPhone && mergedDraft.customerPhone.replace(/\D/g, '').length >= 7) &&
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
          ? `✅ ¡Cupón **${effectiveAppliedCoupon?.codigo || result.detectedCouponCode}** aplicado al carrito!\n\n`
          : '';
        const deliveryMissingNote = !hasCustomerBasics
          ? '\n\nPara continuar, confírmame por favor tu nombre completo, teléfono y si es entrega a domicilio (con dirección) o recoger en tienda.'
          : '';
        botMessage.content = `${prefix}${deterministicSummary}${deliveryMissingNote}`;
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

          botMessage.content = `✅ ¡Pedido registrado con éxito! (**#${shortId}**)\n\n• **Cliente:** ${orderResult.orderData.customerName}\n• **Entrega:** ${orderResult.orderData.customerAddress}\n• **Subtotal productos:** ${formatChatCurrency(orderResult.orderData.subtotal)}\n• **Descuento:** -${formatChatCurrency(orderResult.orderData.discountAmount)}\n• **Envío:** ${formatChatCurrency(orderResult.orderData.deliveryFee)}\n• **Tarifa de servicio:** ${formatChatCurrency(orderResult.orderData.serviceFee ?? 0)}\n• **IVA:** ${formatChatCurrency(orderResult.orderData.vatAmount)}\n• **Total:** ${formatChatCurrency(orderResult.total)}\n\n${waStatusLine}`;
          toast({
            title: '¡Pedido registrado!',
            description: waNotify.sent
              ? `Pedido #${shortId} enviado automáticamente al WhatsApp del negocio.`
              : `Pedido #${shortId} guardado en el sistema.`,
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
          botMessage.content = `${formatChatOrderBreakdownText(quote, mergedDraft.tipoEntrega || 'domicilio', enabledPaymentOptions)}\n\n⚠️ ${orderResult.message}`;
        } else {
          botMessage.content = `⚠️ No pude finalizar tu pedido todavía: ${orderResult.message}`;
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
                    reason: result.suggestion.reason || `Combo recomendado con ${suggestedProduct.name}`,
                    ruleId: result.suggestion.ruleId
                };
                updateSuggestionMetrics({ businessId, ruleId: result.suggestion.ruleId, event: 'shown' });
            }
        }
      }

      setMessages(prev => [...prev, botMessage]);
    } catch (error) {
      setMessages(prev => [...prev, { role: 'model', content: 'Lo siento, tuve un problema al procesar tu mensaje.', timestamp: new Date() }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAcceptSuggestion = (msg: LocalMessage) => {
    if (!msg.suggestionData || !onAddToCart) return;
    const original = products.find(p => p.id === msg.suggestionData?.originalProductId);
    const suggested = products.find(p => p.id === msg.suggestionData?.suggestedProductId);
    
    if (original && isValidCatalogProduct(suggested)) {
        onAddToCart(original, 1);
        onAddToCart(suggested, 1);
        if (msg.suggestionData.ruleId) {
          updateSuggestionMetrics({
            businessId,
            ruleId: msg.suggestionData.ruleId,
            event: 'accepted',
            revenue: suggested.price
          });
        }
        setMessages(prev => [...prev, { role: 'model', content: `✅ ¡Perfecto! He agregado **${original.name}** y **${suggested.name}** a tu carrito.`, timestamp: new Date() }]);
        toast({ title: "Productos agregados" });
    }
  };

  const handleDeclineSuggestion = (msgIndex: number) => {
    setMessages(prev => prev.map((m, idx) => (idx === msgIndex ? { ...m, suggestionData: undefined } : m)));
  };

  /**
   * Parsea el texto del mensaje para renderizar negritas básicas (**texto**).
   */
  const renderMessageContent = (text: string) => {
    if (!text) return null;
    const parts = text.split(/(\*\*.*?\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={i} className="font-black text-inherit">{part.slice(2, -2)}</strong>;
      }
      return part;
    });
  };

  return (
    <div className={cn("fixed z-[100] flex flex-col items-end max-w-[calc(100vw-2rem)]", businessId === 'platform-bot' ? 'bottom-28' : 'bottom-[max(1rem,env(safe-area-inset-bottom))] sm:bottom-6', config.position === 'bottom-left' ? 'left-4 sm:left-6' : 'right-4 sm:right-6')}>
      <AnimatePresence>
        {isOpen && (
          <motion.div initial={{ opacity: 0, scale: 0.9, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9, y: 20 }} className="w-[calc(100vw-2rem)] max-w-[380px] sm:w-[380px] h-[min(500px,70dvh)] sm:h-[500px] mb-4 shadow-2xl flex flex-col border-2 overflow-hidden bg-background rounded-3xl">
            <CardHeader className="p-4 border-b flex flex-row items-center justify-between shrink-0" style={{ backgroundColor: config.headerColor }}>
              <div className="flex items-center gap-3">
                <Avatar className="h-10 w-10 border-2 border-white/20"><AvatarImage src={config.avatarUrl || ''} /><AvatarFallback>{config.assistantName.charAt(0)}</AvatarFallback></Avatar>
                <CardTitle className="text-sm font-bold text-white">{config.assistantName}</CardTitle>
              </div>
              <Button variant="ghost" size="icon" className="text-white h-8 w-8 hover:bg-white/10" onClick={() => setIsOpen(false)}><X className="h-5 w-5" /></Button>
            </CardHeader>
            <ScrollArea className="flex-1 p-4" ref={scrollRef} style={{ backgroundColor: config.secondaryColor }}>
              <div className="space-y-4 pb-4">
                  {messages.map((msg, i) => {
                    const suggested = msg.suggestionData?.suggestedProductId
                      ? products.find(p => p.id === msg.suggestionData?.suggestedProductId)
                      : undefined;
                    const alreadyInCart = suggested ? cartItems.some(item => item.id === suggested.id) : false;
                    const canRenderSuggestion = Boolean(
                      msg.role === 'model' &&
                      msg.suggestionData &&
                      msg.suggestionData.ruleId &&
                      isValidCatalogProduct(suggested) &&
                      !alreadyInCart
                    );
                    
                    return (
                      <div key={i} className="space-y-3">
                          <div className={cn("flex", msg.role === 'user' ? 'justify-end' : 'justify-start')}>
                              <div 
                                className={cn(
                                    "max-w-[85%] p-3 rounded-2xl text-sm shadow-sm whitespace-pre-wrap leading-relaxed", 
                                    msg.role === 'user' ? "bg-primary text-white" : "bg-white border text-gray-800"
                                )} 
                                style={msg.role === 'user' ? { backgroundColor: config.buttonColor } : {}}
                              >
                                {renderMessageContent(msg.content)}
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
                          </div>
                          {canRenderSuggestion && suggested ? (
                              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="bg-emerald-50/60 border border-emerald-200/60 p-4 rounded-[1.5rem] shadow-sm space-y-3 mx-2">
                                  <div className="flex items-center gap-2 text-emerald-700">
                                      <Sparkles className="h-4 w-4 fill-emerald-500" />
                                      <span className="text-[10px] font-black uppercase tracking-widest">Sugerencia especial</span>
                                  </div>
                                  
                                  <div className="flex items-center gap-3 bg-white p-2.5 rounded-xl border border-emerald-100 shadow-sm">
                                    <div className="relative w-14 h-14 rounded-lg overflow-hidden flex-shrink-0 bg-gray-50 border">
                                      {suggested.images?.[0] ? (
                                        <img 
                                          src={suggested.images[0]} 
                                          alt={suggested.name} 
                                          className="w-full h-full object-cover" 
                                        />
                                      ) : (
                                        <div className="w-full h-full flex items-center justify-center text-muted-foreground/30"><ShoppingCart size={20} /></div>
                                      )}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <h4 className="text-xs font-bold text-gray-900 truncate">{suggested.name}</h4>
                                      <p className="text-xs font-black text-emerald-600 mt-0.5">{formatChatCurrency(planContext ? calcularPrecioCliente(suggested.basePrice ?? suggested.price, planContext, channel) : suggested.price)}</p>
                                      <span className="text-[9px] font-bold text-muted-foreground uppercase">Recomendado para ti</span>
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-2 gap-2 mt-3">
                                      <Button 
                                          size="sm" 
                                          className="w-full font-black h-10 gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white border-none shadow-md transition-all active:scale-95" 
                                          onClick={() => handleAcceptSuggestion(msg)}
                                      >
                                          <CheckCircle2 className="h-4 w-4" /> Agregar
                                      </Button>
                                      <Button 
                                          size="sm" 
                                          variant="outline" 
                                          className="w-full font-bold h-10 gap-2 rounded-xl bg-white border-emerald-100 text-emerald-700 hover:bg-emerald-50 transition-all active:scale-95" 
                                          onClick={() => handleDeclineSuggestion(i)}
                                      >
                                          No, gracias
                                      </Button>
                                  </div>
                              </motion.div>
                          ) : null}
                      </div>
                  )})}
                  {isLoading && <div className="flex justify-start"><div className="bg-white border p-3 rounded-2xl shadow-sm"><Loader2 className="h-4 w-4 animate-spin text-primary" /></div></div>}
              </div>
            </ScrollArea>
            <CardFooter className="p-4 border-t bg-white shrink-0">
              <div className="flex w-full gap-2">
                <Input placeholder="Pregunta por productos o cupones..." value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleSend()} className="h-10" />
                <Button size="icon" onClick={handleSend} disabled={isLoading || !input.trim()} style={{ backgroundColor: config.buttonColor }}><Send className="h-4 w-4" /></Button>
              </div>
            </CardFooter>
          </motion.div>
        )}
      </AnimatePresence>
      <Button size="lg" className={cn("rounded-full h-14 w-14 sm:h-16 sm:w-16 shadow-xl hover:scale-105 transition-transform overflow-hidden", config.avatarUrl && !isOpen ? "p-0" : "")} style={{ backgroundColor: config.buttonColor }} onClick={() => setIsOpen(!isOpen)}>
        {isOpen ? <X className="h-8 w-8 text-white" /> : config.avatarUrl ? <img src={config.avatarUrl} alt="Avatar" className="h-full w-full object-cover" /> : <MessageCircle className="h-8 w-8 text-white" />}
      </Button>
    </div>
  );
}
