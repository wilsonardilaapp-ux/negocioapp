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

// 1. src/components/catalogo/public-product-card.tsx — Catálogo público muestra exclusivamente Precio Base y sin etiqueta Markix
{
  const file = 'src/components/catalogo/public-product-card.tsx';
  ensureBackup(file);
  const updated = replaceExact(file, [
    {
      label: 'Mostrar precio base y eliminar Servicio Markix incl.',
      find: `          ) : (
            <div className="flex items-baseline flex-wrap">
              <p className="text-2xl font-black text-primary">
                  {formatCurrency(calcularPrecioCliente(product.basePrice ?? product.price, planContext))}
              </p>
              {planContext?.planType === 'hibrido' && (
                <span 
                  className="text-[10px] font-medium text-muted-foreground ml-2 bg-muted px-1.5 py-0.5 rounded cursor-help"
                  title="Incluye tarifa de servicio Markix"
                >
                  Servicio Markix incl.
                </span>
              )}
            </div>
          )}`,
      replace: `          ) : (
            <div className="flex items-baseline flex-wrap">
              <p className="text-2xl font-black text-primary">
                  {formatCurrency(product.basePrice ?? product.price)}
              </p>
            </div>
          )}`
    }
  ]);
  filesToWrite.push({ file, updated });
}

// 2. src/app/(public)/catalog/[businessId]/page.tsx — Agregar al carrito conserva Precio Base
{
  const file = 'src/app/(public)/catalog/[businessId]/page.tsx';
  ensureBackup(file);
  const updated = replaceExact(file, [
    {
      label: 'handleAddToCart conserva precio base en cartItems',
      find: `    const handleAddToCart = (rawProduct: Product, quantity: number) => {
        const effectiveBase = rawProduct.basePrice ?? rawProduct.price;
        const effectiveClient = calcularPrecioCliente(effectiveBase, pricingContext);
        const product: Product = { ...rawProduct, price: effectiveClient, basePrice: effectiveBase };
        const discountInfo = promotionService.calculateDiscountedPrice(product, pageData.promotions || []);`,
      replace: `    const handleAddToCart = (rawProduct: Product, quantity: number) => {
        const effectiveBase = rawProduct.basePrice ?? rawProduct.price;
        const product: Product = { ...rawProduct, price: effectiveBase, basePrice: effectiveBase };
        const discountInfo = promotionService.calculateDiscountedPrice(product, pageData.promotions || []);`
    }
  ]);
  filesToWrite.push({ file, updated });
}

// 3. src/components/catalogo/cart-drawer.tsx — Eliminar banner de cargo de servicio Markix
{
  const file = 'src/components/catalogo/cart-drawer.tsx';
  ensureBackup(file);
  const updated = replaceExact(file, [
    {
      label: 'Eliminar banner de cargo de servicio Markix en CartDrawer',
      find: `              {planContext?.planType === 'hibrido' && (
                <p className="text-xs font-semibold text-primary/90 text-center w-full bg-primary/10 py-1.5 px-3 rounded-lg">
                  Cargo de servicio Markix incluido en los precios
                </p>
              )}
              <Button`,
      replace: `              <Button`
    }
  ]);
  filesToWrite.push({ file, updated });
}

// 4. src/components/catalogo/product-form.tsx — Ocultar precios internos al dueño; visibles solo para super_admin
{
  const file = 'src/components/catalogo/product-form.tsx';
  ensureBackup(file);
  const updated = replaceExact(file, [
    {
      label: 'Importar useUser en product-form.tsx',
      find: `import { useToast } from '@/hooks/use-toast';`,
      replace: `import { useToast } from '@/hooks/use-toast';
import { useUser } from '@/firebase';`
    },
    {
      label: 'Condicionar precios cliente a isSuperAdmin en formulario',
      find: `    const { register, handleSubmit, control, reset, watch, formState: { errors } } = useForm<z.infer<typeof productSchema>>({
        resolver: zodResolver(productSchema),
    });

    const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
    const [mainImage, setMainImage] = useState<MediaItem | null>(null);
    const [isUploading, setIsUploading] = useState<number | null>(null);
    const { toast } = useToast();
    const watchedPrice = watch("price");
    const liveClientPriceDom = calcularPrecioCliente(watchedPrice, planContext, 'domicilio');
    const liveClientPriceMesa = calcularPrecioCliente(watchedPrice, planContext, 'mesa');
    const isHybridPlan = planContext?.planType === 'hibrido';`,
      replace: `    const { profile } = useUser();
    const isSuperAdmin = profile?.role === 'super_admin';

    const { register, handleSubmit, control, reset, watch, formState: { errors } } = useForm<z.infer<typeof productSchema>>({
        resolver: zodResolver(productSchema),
    });

    const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
    const [mainImage, setMainImage] = useState<MediaItem | null>(null);
    const [isUploading, setIsUploading] = useState<number | null>(null);
    const { toast } = useToast();
    const watchedPrice = watch("price");
    const liveClientPriceDom = calcularPrecioCliente(watchedPrice, planContext, 'domicilio');
    const liveClientPriceMesa = calcularPrecioCliente(watchedPrice, planContext, 'mesa');
    const isHybridPlan = planContext?.planType === 'hibrido';`
    },
    {
      label: 'Renderizar inputs de Precio Cliente solo para super_admin',
      find: `                        {isHybridPlan ? (
                          <>
                            <div>
                              <Label htmlFor="clientPriceDom">Precio Cliente (Domicilio)</Label>
                              <Input 
                                id="clientPriceDom" 
                                type="text" 
                                readOnly 
                                disabled 
                                value={liveClientPriceDom > 0 ? new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(liveClientPriceDom) : '$ 0'} 
                                className="bg-muted font-bold text-primary" 
                              />
                              <p className="text-[10px] text-muted-foreground mt-1">
                                Tarifa de servicio en domicilio.
                              </p>
                            </div>
                            <div>
                              <Label htmlFor="clientPriceMesa">Precio Cliente (Mesa QR)</Label>
                              <Input 
                                id="clientPriceMesa" 
                                type="text" 
                                readOnly 
                                disabled 
                                value={liveClientPriceMesa > 0 ? new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(liveClientPriceMesa) : '$ 0'} 
                                className="bg-muted font-bold text-primary" 
                              />
                              <p className="text-[10px] text-muted-foreground mt-1">
                                Tarifa de servicio en mesa.
                              </p>
                            </div>
                          </>
                        ) : (
                          <div>
                            <Label htmlFor="clientPrice">Precio final al cliente</Label>
                            <Input 
                              id="clientPrice" 
                              type="text" 
                              readOnly 
                              disabled 
                              value={liveClientPriceDom > 0 ? new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(liveClientPriceDom) : '$ 0'} 
                              className="bg-muted font-bold text-primary" 
                            />
                            <p className="text-[10px] text-muted-foreground mt-1">
                              Tu plan incluye el servicio por mensualidad. Sin comisiones.
                            </p>
                          </div>
                        )}`,
      replace: `                        {isSuperAdmin && (
                          isHybridPlan ? (
                            <>
                              <div>
                                <Label htmlFor="clientPriceDom">Precio Cliente (Domicilio)</Label>
                                <Input 
                                  id="clientPriceDom" 
                                  type="text" 
                                  readOnly 
                                  disabled 
                                  value={liveClientPriceDom > 0 ? new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(liveClientPriceDom) : '$ 0'} 
                                  className="bg-muted font-bold text-primary" 
                                />
                                <p className="text-[10px] text-muted-foreground mt-1">
                                  Tarifa de servicio en domicilio.
                                </p>
                              </div>
                              <div>
                                <Label htmlFor="clientPriceMesa">Precio Cliente (Mesa QR)</Label>
                                <Input 
                                  id="clientPriceMesa" 
                                  type="text" 
                                  readOnly 
                                  disabled 
                                  value={liveClientPriceMesa > 0 ? new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(liveClientPriceMesa) : '$ 0'} 
                                  className="bg-muted font-bold text-primary" 
                                />
                                <p className="text-[10px] text-muted-foreground mt-1">
                                  Tarifa de servicio en mesa.
                                </p>
                              </div>
                            </>
                          ) : (
                            <div>
                              <Label htmlFor="clientPrice">Precio final al cliente</Label>
                              <Input 
                                id="clientPrice" 
                                type="text" 
                                readOnly 
                                disabled 
                                value={liveClientPriceDom > 0 ? new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(liveClientPriceDom) : '$ 0'} 
                                className="bg-muted font-bold text-primary" 
                              />
                              <p className="text-[10px] text-muted-foreground mt-1">
                                Tu plan incluye el servicio por mensualidad. Sin comisiones.
                              </p>
                            </div>
                          )
                        )}`
    }
  ]);
  filesToWrite.push({ file, updated });
}

// 5. src/components/catalogo/product-card.tsx — Ocultar Precio Cliente en dashboard si no es super_admin
{
  const file = 'src/components/catalogo/product-card.tsx';
  ensureBackup(file);
  const updated = replaceExact(file, [
    {
      label: 'Importar useUser en product-card.tsx',
      find: `import { cn, stripHtml } from '@/lib/utils';`,
      replace: `import { cn, stripHtml } from '@/lib/utils';
import { useUser } from '@/firebase';`
    },
    {
      label: 'Ocultar bloque Precio Cliente al propietario no super_admin',
      find: `    const firstImage = product.images?.[0];
    const hasImage = !!(firstImage && firstImage.trim() !== "" && !imgError);
    const isMediaVideo = isVideo(firstImage || "");`,
      replace: `    const { profile } = useUser();
    const isSuperAdmin = profile?.role === 'super_admin';
    const firstImage = product.images?.[0];
    const hasImage = !!(firstImage && firstImage.trim() !== "" && !imgError);
    const isMediaVideo = isVideo(firstImage || "");`
    },
    {
      label: 'Renderizar Precio Cliente solo si isSuperAdmin',
      find: `                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>Precio Base (tu ganancia):</span>
                          <span className="font-semibold text-foreground">{formatCurrency(rawBase)}</span>
                        </div>
                        <div className="flex flex-col gap-0.5 pt-0.5">
                          <span className="text-[11px] font-semibold text-primary">Precio Cliente:</span>
                          {isHybrid && pDom !== pMesa ? (
                            <div className="text-xs font-bold text-foreground flex items-center justify-between bg-muted/40 px-2 py-1 rounded">
                              <span>Domicilio: <strong className="text-primary">{formatCurrency(pDom)}</strong></span>
                              <span>·</span>
                              <span>Mesa: <strong className="text-primary">{formatCurrency(pMesa)}</strong></span>
                            </div>
                          ) : (
                            <span className="text-lg font-bold text-primary">
                              {formatCurrency(pDom)}
                            </span>
                          )}
                        </div>`,
      replace: `                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>Precio Base (tu ganancia):</span>
                          <span className="font-semibold text-foreground">{formatCurrency(rawBase)}</span>
                        </div>
                        {isSuperAdmin && (
                          <div className="flex flex-col gap-0.5 pt-0.5">
                            <span className="text-[11px] font-semibold text-primary">Precio Cliente:</span>
                            {isHybrid && pDom !== pMesa ? (
                              <div className="text-xs font-bold text-foreground flex items-center justify-between bg-muted/40 px-2 py-1 rounded">
                                <span>Domicilio: <strong className="text-primary">{formatCurrency(pDom)}</strong></span>
                                <span>·</span>
                                <span>Mesa: <strong className="text-primary">{formatCurrency(pMesa)}</strong></span>
                              </div>
                            ) : (
                              <span className="text-lg font-bold text-primary">
                                {formatCurrency(pDom)}
                              </span>
                            )}
                          </div>
                        )}`
    }
  ]);
  filesToWrite.push({ file, updated });
}

// 6. src/ai/flows/public-menu-chatbot-flow.ts — Chatbot entrega precio base real sin incremento ni etiqueta
{
  const file = 'src/ai/flows/public-menu-chatbot-flow.ts';
  ensureBackup(file);
  const updated = replaceExact(file, [
    {
      label: 'Catálogo en prompt usa precio base del producto sin inflar',
      find: `      const getFinalClientPrice = (p: any): number => {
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
      }).join('\\n');`,
      replace: `      const getFinalClientPrice = (p: any): number => {
        const basePrice = Number(p.basePrice ?? p.price) || 0;
        const applicablePromo = promos.find(pr =>
          pr.isActive &&
          (pr.type === 'percentage' || pr.type === 'fixed') &&
          (
            pr.applicableTo === 'all_catalog' ||
            (pr.applicableTo === 'specific_item' && pr.itemId === p.id) ||
            (pr.applicableTo === 'category' && (pr.categoryName || '').trim().toLowerCase() === String(p.category || '').trim().toLowerCase())
          )
        );
        if (!applicablePromo) return basePrice;
        if (applicablePromo.type === 'percentage') return Math.round(basePrice * (1 - applicablePromo.discountValue / 100));
        if (applicablePromo.type === 'fixed') return Math.round(Math.max(0, basePrice - applicablePromo.discountValue));
        return basePrice;
      };

      const formatPriceCOP = (val: number) =>
        new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(val);

      const formattedCatalog = products.map((p: any) => {
        const finalPrice = getFinalClientPrice(p);
        return \`- \${p.name} (ID: \${p.id}): \${formatPriceCOP(finalPrice)}\`;
      }).join('\\n');`
    }
  ]);
  filesToWrite.push({ file, updated });
}

// 7. src/components/public-menu-chatbot/PublicMenuChatWidget.tsx — Carrito de chat y sugerencia usan precio base
{
  const file = 'src/components/public-menu-chatbot/PublicMenuChatWidget.tsx';
  ensureBackup(file);
  const updated = replaceExact(file, [
    {
      label: 'handleAddToCart en chat usa effectiveBase sin inflar',
      find: `          const effectiveBase = targetProduct.basePrice ?? targetProduct.price;
          const effectiveClient = planContext ? calcularPrecioCliente(effectiveBase, planContext, channel) : effectiveBase;
          const pricedProduct: Product = { ...targetProduct, price: effectiveClient, basePrice: effectiveBase };`,
      replace: `          const effectiveBase = targetProduct.basePrice ?? targetProduct.price;
          const pricedProduct: Product = { ...targetProduct, price: effectiveBase, basePrice: effectiveBase };`
    },
    {
      label: 'Tarjeta de sugerencia en chat muestra precio base',
      find: `<p className="text-xs font-black text-emerald-600 mt-0.5">{formatChatCurrency(planContext ? calcularPrecioCliente(suggested.basePrice ?? suggested.price, planContext, channel) : suggested.price)}</p>`,
      replace: `<p className="text-xs font-black text-emerald-600 mt-0.5">{formatChatCurrency(suggested.basePrice ?? suggested.price)}</p>`
    }
  ]);
  filesToWrite.push({ file, updated });
}

// 8. src/services/chat-order-service.ts — Desglose unificado: Producto, IVA, Subtotal, Envío, Tarifa de servicio, TOTAL
{
  const file = 'src/services/chat-order-service.ts';
  ensureBackup(file);
  const updated = replaceExact(file, [
    {
      label: 'orderItems en calculateChatOrderSummary usa precio base unitario',
      find: `  const orderItems: OrderItem[] = cartItems.map((item) => {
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
  });`,
      replace: `  const orderItems: OrderItem[] = cartItems.map((item) => {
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
  });`
    },
    {
      label: 'formatChatOrderBreakdownText estructura exacta con Producto, IVA, Subtotal con IVA, Envío, Tarifa de servicio, TOTAL',
      find: `  lines.push('');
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

  lines.push(\`- **Total definitivo: \${formatCurrencyCOP(summary.total)}**\`);`,
      replace: `  lines.push('');
  lines.push(\`- Producto: **\${formatCurrencyCOP(summary.subtotalProducts)}**\`);

  if (summary.discountAmount > 0) {
    lines.push(\`- Descuento (\${summary.discountLabel}): **-\${formatCurrencyCOP(summary.discountAmount)}**\`);
  }
  if (summary.packagingCost > 0) {
    lines.push(\`- Empaque: **\${formatCurrencyCOP(summary.packagingCost)}**\`);
  }
  if (summary.vatAmount > 0) {
    lines.push(\`- IVA (\${summary.vatRate}%): **\${formatCurrencyCOP(summary.vatAmount)}**\`);
  }
  const subtotalWithVat = (summary.subtotalProducts - summary.discountAmount + summary.packagingCost) + summary.vatAmount;
  lines.push(\`- Subtotal: **\${formatCurrencyCOP(subtotalWithVat)}**\`);

  if (tipoEntrega === 'recoger_en_tienda') {
    lines.push('- Envío: **Gratis (recoger en tienda)**');
  } else {
    lines.push(\`- Envío: **\${summary.deliveryFee > 0 ? formatCurrencyCOP(summary.deliveryFee) : 'Gratis'}**\`);
  }
  if (summary.serviceFee > 0) {
    lines.push(\`- Tarifa de servicio: **\${formatCurrencyCOP(summary.serviceFee)}**\`);
  }

  lines.push(\`- **TOTAL: \${formatCurrencyCOP(summary.total)}**\`);`
    }
  ]);
  filesToWrite.push({ file, updated });
}

// 9. src/actions/chat-whatsapp-notification.ts — Mensaje de WhatsApp con estructura Producto, IVA, Subtotal, Envío, Tarifa de servicio, TOTAL
{
  const file = 'src/actions/chat-whatsapp-notification.ts';
  ensureBackup(file);
  const updated = replaceExact(file, [
    {
      label: 'buildChatOrderWhatsAppSummary estructura exacta solicitada',
      find: `  const paymentLabel = PAYMENT_METHOD_LABELS[order.paymentMethod] ?? order.paymentMethod;

  orderSummary += \`\${separator}\\n\`;
  orderSummary += \`\${emoReceipt} RESUMEN DE LA COMPRA\\n\`;
  orderSummary += \`Subtotal:      \${formatCurrency(order.subtotal).padStart(12)}\\n\`;

  if (order.discountAmount > 0) {
    orderSummary += \`\${((order.discountLabel || 'Descuento') + ':').padEnd(14)}-\${formatCurrency(order.discountAmount).padStart(12)}\\n\`;
  }

  if (totalPromoSavings > 0) {
    orderSummary += \`\\uD83C\\uDF89 Ahorraste:   \${formatCurrency(totalPromoSavings).padStart(12)}\\n\`;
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
  orderSummary += \`\${emoMoneyBag} TOTAL:      \${formatCurrency(order.total).padStart(12)}\\n\`;`,
      replace: `  const paymentLabel = PAYMENT_METHOD_LABELS[order.paymentMethod] ?? order.paymentMethod;
  const subtotalWithVat = (order.subtotal - (order.discountAmount || 0) + (order.packagingCost || 0)) + (order.vatAmount || 0);

  orderSummary += \`\${separator}\\n\`;
  orderSummary += \`\${emoReceipt} RESUMEN DE LA COMPRA\\n\`;
  orderSummary += \`Producto:          \${formatCurrency(order.subtotal).padStart(12)}\\n\`;

  if (order.discountAmount > 0) {
    orderSummary += \`\${((order.discountLabel || 'Descuento') + ':').padEnd(19)}-\${formatCurrency(order.discountAmount).padStart(12)}\\n\`;
  }

  if (totalPromoSavings > 0) {
    orderSummary += \`\\uD83C\\uDF89 Ahorraste:   \${formatCurrency(totalPromoSavings).padStart(12)}\\n\`;
  }

  if (order.packagingCost > 0) {
    orderSummary += \`Empaque:           \${formatCurrency(order.packagingCost).padStart(12)}\\n\`;
  }

  if (order.vatAmount > 0) {
    const vatLabel = vatRate ? \`IVA (\${vatRate}%):\` : 'IVA:';
    orderSummary += \`\${vatLabel.padEnd(19)}\${formatCurrency(order.vatAmount).padStart(12)}\\n\`;
  }

  orderSummary += \`Subtotal:          \${formatCurrency(subtotalWithVat).padStart(12)}\\n\`;
  orderSummary += \`Envío:             \${order.tipoEntrega === 'domicilio' ? formatCurrency(order.deliveryFee).padStart(12) : 'Gratis'.padStart(12)}\\n\`;

  if ((order.serviceFee ?? 0) > 0) {
    orderSummary += \`Tarifa de servicio:\${formatCurrency(order.serviceFee || 0).padStart(12)}\\n\`;
  }

  orderSummary += \`\${subSeparator}\\n\`;
  orderSummary += \`\${emoMoneyBag} TOTAL:          \${formatCurrency(order.total).padStart(12)}\\n\`;`
    }
  ]);
  filesToWrite.push({ file, updated });
}

// 10. src/components/catalogo/purchase-modal.tsx — Opción B: checkout manual unificado con precio base y misma estructura
{
  const file = 'src/components/catalogo/purchase-modal.tsx';
  ensureBackup(file);
  const updated = replaceExact(file, [
    {
      label: 'purchase-modal usa precio base unitario en orderItems',
      find: `        const orderItems: OrderItem[] = cartItems.map(item => {
            const basePrice = item.basePrice ?? item.price;
            const itemUnitPrice = item.appliedPromotion?.discountedPrice ?? (planContext ? calcularPrecioCliente(basePrice, planContext, channel) : item.price);
            const itemSubtotal = itemUnitPrice * item.quantity;`,
      replace: `        const orderItems: OrderItem[] = cartItems.map(item => {
            const basePrice = item.basePrice ?? item.price;
            const itemUnitPrice = item.appliedPromotion?.discountedPrice ?? basePrice;
            const itemSubtotal = itemUnitPrice * item.quantity;`
    },
    {
      label: 'purchase-modal WhatsApp mensaje con estructura Producto, IVA, Subtotal, Envío, Tarifa de servicio, TOTAL',
      find: `        const paymentLabel = PAYMENT_METHOD_LABELS[selectedPaymentMethod] ?? selectedPaymentMethod;
        
        orderSummary += \`\${separator}\\n\`;
        orderSummary += \`\${emoReceipt} RESUMEN DE LA COMPRA\\n\`;
        orderSummary += \`Subtotal:      \${formatCurrency(subtotalProducts).padStart(12)}\\n\`;

        if (finalDiscountAmount > 0) {
            orderSummary += \`\${(discountLabel + ':').padEnd(14)}-\${formatCurrency(finalDiscountAmount).padStart(12)}\\n\`;
        }

        if (totalPromoSavings > 0) {
            orderSummary += \`🎉 Ahorraste:   \${formatCurrency(totalPromoSavings).padStart(12)}\\n\`;
        }

        if (packagingTotal > 0) {
            orderSummary += \`Empaque:       \${formatCurrency(packagingTotal).padStart(12)}\\n\`;
        }

        orderSummary += \`Envío:         \${tipoEntrega === 'domicilio' ? formatCurrency(deliveryFee).padStart(12) : 'Gratis'.padStart(12)}\\n\`;

        if (serviceFee > 0) {
            orderSummary += \`Tarifa de servicio: \${formatCurrency(serviceFee).padStart(8)}\\n\`;
        }

        if (vatAmount > 0) {
            orderSummary += \`IVA (\${businessInfo?.vatRate}%):     \${formatCurrency(vatAmount).padStart(12)}\\n\`;
        }

        orderSummary += \`\${subSeparator}\\n\`;
        orderSummary += \`\${emoMoneyBag} TOTAL:      \${formatCurrency(total).padStart(12)}\\n\`;`,
      replace: `        const paymentLabel = PAYMENT_METHOD_LABELS[selectedPaymentMethod] ?? selectedPaymentMethod;
        const subtotalWithVat = (subtotalProducts - finalDiscountAmount + packagingTotal) + vatAmount;
        
        orderSummary += \`\${separator}\\n\`;
        orderSummary += \`\${emoReceipt} RESUMEN DE LA COMPRA\\n\`;
        orderSummary += \`Producto:          \${formatCurrency(subtotalProducts).padStart(12)}\\n\`;

        if (finalDiscountAmount > 0) {
            orderSummary += \`\${(discountLabel + ':').padEnd(19)}-\${formatCurrency(finalDiscountAmount).padStart(12)}\\n\`;
        }

        if (totalPromoSavings > 0) {
            orderSummary += \`\\uD83C\\uDF89 Ahorraste:   \${formatCurrency(totalPromoSavings).padStart(12)}\\n\`;
        }

        if (packagingTotal > 0) {
            orderSummary += \`Empaque:           \${formatCurrency(packagingTotal).padStart(12)}\\n\`;
        }

        if (vatAmount > 0) {
            const vatLabel = businessInfo?.vatRate ? \`IVA (\${businessInfo.vatRate}%):\` : 'IVA:';
            orderSummary += \`\${vatLabel.padEnd(19)}\${formatCurrency(vatAmount).padStart(12)}\\n\`;
        }

        orderSummary += \`Subtotal:          \${formatCurrency(subtotalWithVat).padStart(12)}\\n\`;
        orderSummary += \`Envío:             \${tipoEntrega === 'domicilio' ? formatCurrency(deliveryFee).padStart(12) : 'Gratis'.padStart(12)}\\n\`;

        if (serviceFee > 0) {
            orderSummary += \`Tarifa de servicio:\${formatCurrency(serviceFee).padStart(12)}\\n\`;
        }

        orderSummary += \`\${subSeparator}\\n\`;
        orderSummary += \`\${emoMoneyBag} TOTAL:          \${formatCurrency(total).padStart(12)}\\n\`;`
    }
  ]);
  filesToWrite.push({ file, updated });
}

console.log('\n=== APLICANDO CAMBIOS QUIRÚRGICOS ===');
for (const { file, updated } of filesToWrite) {
  fs.writeFileSync(file, updated, 'utf8');
  console.log(`💾 Guardado: ${file}`);
}

console.log('\n=== DIFF DE ARCHIVOS MODIFICADOS ===');
console.log(execSync('git diff -- ' + filesToWrite.map(f => `"${f.file}"`).join(' '), { encoding: 'utf8' }));

console.log('\n=== VERIFICACIÓN TYPESCRIPT Y BUILD ===');
execSync('npx tsc --noEmit', { stdio: 'inherit' });
console.log('✅ TypeScript OK (0 errores).');
execSync('npm run build', { stdio: 'inherit' });
console.log('✅ Build OK.');
