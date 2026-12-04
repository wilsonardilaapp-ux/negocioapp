const fs = require('fs');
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
      throw new Error(`[ABORTADO] El bloque "${label}" apareció ${occurrences} veces en ${filePath} (se esperaba exactamente 1).`);
    }
    content = content.replace(find, replace);
    console.log(`  ✔ ${filePath} -> ${label}`);
  }
  return content;
}

const filesToWrite = [];

// 1. src/models/public-menu-chatbot.ts
{
  const file = 'src/models/public-menu-chatbot.ts';
  ensureBackup(file);
  const updated = replaceExact(file, [
    {
      label: 'Agregar campo opcional suggestion en PublicMenuChatbotOutputSchema',
      find: `  detectedCouponCode: z.string().optional().describe('Código de cupón si el usuario menciona uno o quiere aplicarlo'),
});`,
      replace: `  detectedCouponCode: z.string().optional().describe('Código de cupón si el usuario menciona uno o quiere aplicarlo'),
  suggestion: z.object({
    suggestedProductId: z.string(),
    suggestionType: z.enum(['cross-sell', 'upsell', 'bundle']),
    reason: z.string(),
    ruleId: z.string(),
  }).optional().describe('Sugerencia válida proveniente exclusivamente de una regla activa'),
});`
    }
  ]);
  filesToWrite.push({ file, updated });
}

// 2. src/ai/flows/suggestion-flow.ts
{
  const file = 'src/ai/flows/suggestion-flow.ts';
  ensureBackup(file);
  const updated = replaceExact(file, [
    {
      label: 'Validar producto activo, nombre y precio válido antes de retornar sugerencia',
      find: `    if (suggestedDoc.exists) {
      const suggestion: SuggestionOutput = {
        suggestedProduct: { ...suggestedDoc.data(), id: suggestedDoc.id } as Product,
        suggestionType: bestRule.suggestionType,
        reason: 'Sugerencia especial para ti',
        ruleId: bestRule.id,
      };
      console.log('🔴 [DEBUG getSuggestion RESULT]:', suggestion);
      return suggestion;
    }`,
      replace: `    if (suggestedDoc.exists && bestRule.suggestedItem !== triggerId) {
      const rawData = suggestedDoc.data() as Record<string, any> | undefined;
      const isProductActive = rawData && rawData.active !== false && rawData.isActive !== false;
      const hasValidName = typeof rawData?.name === 'string' && rawData.name.trim().length > 0;
      const hasValidPrice = typeof rawData?.price === 'number' && Number.isFinite(rawData.price) && rawData.price > 0;

      if (isProductActive && hasValidName && hasValidPrice) {
        const suggestion: SuggestionOutput = {
          suggestedProduct: { ...rawData, id: suggestedDoc.id } as Product,
          suggestionType: bestRule.suggestionType,
          reason: 'Sugerencia especial para ti',
          ruleId: bestRule.id,
        };
        console.log('🔴 [DEBUG getSuggestion RESULT]:', suggestion);
        return suggestion;
      }
    }`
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
      label: 'Importar getSuggestion desde ./suggestion-flow',
      find: `import type { Promotion } from '@/models/promotion';`,
      replace: `import type { Promotion } from '@/models/promotion';
import { getSuggestion } from './suggestion-flow';`
    },
    {
      label: 'Agregar restricción explícita de sugerencias en systemPrompt',
      find: `7. NUNCA inventes códigos ni porcentajes que no estén en la lista.\`;`,
      replace: `7. NUNCA inventes códigos ni porcentajes que no estén en la lista.
8. SUGERENCIAS DE PRODUCTOS: No sugieras productos adicionales ni emitas campos de sugerencia. Solo puedes ofrecer una sugerencia si el sistema te entrega explícitamente una sugerencia válida proveniente de una regla activa.\`;`
    },
    {
      label: 'Consultar reglas activas en backend antes de devolver campo suggestion',
      find: `      return { answer: rawAnswer, source: 'ai_generated', detectedProductId, detectedCouponCode };`,
      replace: `      let suggestion: PublicMenuChatbotOutput['suggestion'] = undefined;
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
      label: 'Quitar import no usado de getSuggestion en cliente',
      find: `import { publicMenuChatbotFlow } from '@/ai/flows/public-menu-chatbot-flow';
import { getSuggestion } from '@/ai/flows/suggestion-flow';
import { updateSuggestionMetrics } from '@/ai/flows/update-suggestion-metrics-flow';`,
      replace: `import { publicMenuChatbotFlow } from '@/ai/flows/public-menu-chatbot-flow';
import { updateSuggestionMetrics } from '@/ai/flows/update-suggestion-metrics-flow';`
    },
    {
      label: 'Agregar prop opcional cartItems a PublicMenuChatWidget',
      find: `interface PublicMenuChatWidgetProps {
  businessId: string;
  isPreview?: boolean;
  products?: Product[];
  onAddToCart?: (product: Product, quantity: number) => void;
  onApplyCoupon?: (code: string) => Promise<{ success: boolean, message?: string }>;
}

export function PublicMenuChatWidget({ businessId, isPreview = false, products = [], onAddToCart, onApplyCoupon }: PublicMenuChatWidgetProps) {`,
      replace: `interface PublicMenuChatWidgetProps {
  businessId: string;
  isPreview?: boolean;
  products?: Product[];
  cartItems?: { id: string }[];
  onAddToCart?: (product: Product, quantity: number) => void;
  onApplyCoupon?: (code: string) => Promise<{ success: boolean, message?: string }>;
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

export function PublicMenuChatWidget({ businessId, isPreview = false, products = [], cartItems = [], onAddToCart, onApplyCoupon }: PublicMenuChatWidgetProps) {`
    },
    {
      label: 'Usar solo result.suggestion validado del backend y registrar métrica real shown',
      find: `      // Lógica de Sugerencias
      if (result.detectedProductId && !isPreview) {
        const originalProduct = products.find(p => 
            p.id === result.detectedProductId || 
            p.name.toLowerCase().trim() === result.detectedProductId?.toLowerCase().trim()
        );

        if (originalProduct) {
            botMessage.detectedProductId = originalProduct.id;
            const suggestion = await getSuggestion({ businessId, productId: originalProduct.id });

            if (suggestion && suggestion.suggestedProduct) {
                botMessage.suggestionData = {
                    originalProductId: originalProduct.id,
                    suggestedProductId: suggestion.suggestedProduct.id,
                    reason: suggestion.reason || \`Combo recomendado con \${suggestion.suggestedProduct.name}\`,
                    ruleId: suggestion.ruleId
                };
                updateSuggestionMetrics({ businessId, ruleId: suggestion.ruleId || 'ai-generated', event: 'shown' });
            }
        }
      }`,
      replace: `      // Lógica de Sugerencias (solo si el backend entrega una sugerencia válida de una regla activa)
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
      }`
    },
    {
      label: 'Actualizar handleAcceptSuggestion y reemplazar fallback por handleDeclineSuggestion',
      find: `  const handleAcceptSuggestion = (msg: LocalMessage) => {
    if (!msg.suggestionData || !onAddToCart) return;
    const original = products.find(p => p.id === msg.suggestionData?.originalProductId);
    const suggested = products.find(p => p.id === msg.suggestionData?.suggestedProductId);
    
    if (original && suggested) {
        onAddToCart(original, 1);
        onAddToCart(suggested, 1);
        updateSuggestionMetrics({ businessId, ruleId: msg.suggestionData.ruleId || 'ai-generated', event: 'accepted' });
        setMessages(prev => [...prev, { role: 'model', content: \`✅ ¡Perfecto! He agregado **\${original.name}** y **\${suggested.name}** a tu carrito.\`, timestamp: new Date() }]);
        toast({ title: "Productos agregados" });
    }
  };

  const handleAddOnlyOriginal = (msg: LocalMessage) => {
    if (!onAddToCart || !msg.detectedProductId) return;
    const product = products.find(p => p.id === msg.detectedProductId);
    if (product) {
        onAddToCart(product, 1);
        setMessages(prev => [...prev, { role: 'model', content: \`✅ Listo, he agregado **\${product.name}** a tu carrito.\`, timestamp: new Date() }]);
        toast({ title: "Producto agregado" });
    }
  };`,
      replace: `  const handleAcceptSuggestion = (msg: LocalMessage) => {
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
        setMessages(prev => [...prev, { role: 'model', content: \`✅ ¡Perfecto! He agregado **\${original.name}** y **\${suggested.name}** a tu carrito.\`, timestamp: new Date() }]);
        toast({ title: "Productos agregados" });
    }
  };

  const handleDeclineSuggestion = (msgIndex: number) => {
    setMessages(prev => prev.map((m, idx) => (idx === msgIndex ? { ...m, suggestionData: undefined } : m)));
  };`
    },
    {
      label: 'Proteger renderizado de tarjeta de sugerencia (nunca renderizar vacía ni por detectedProductId solo)',
      find: `                  {messages.map((msg, i) => {
                    const product = products.find(p => p.id === msg.detectedProductId);
                    const suggested = products.find(p => p.id === msg.suggestionData?.suggestedProductId);
                    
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
                              </div>
                          </div>
                          {msg.role === 'model' && (msg.detectedProductId || msg.suggestionData) && (
                              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="bg-emerald-50/60 border border-emerald-200/60 p-4 rounded-[1.5rem] shadow-sm space-y-3 mx-2">
                                  <div className="flex items-center gap-2 text-emerald-700">
                                      <Sparkles className="h-4 w-4 fill-emerald-500" />
                                      <span className="text-[10px] font-black uppercase tracking-widest">Sugerencia especial</span>
                                  </div>
                                  
                                  {suggested && (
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
                                        <p className="text-xs font-black text-emerald-600 mt-0.5">\${suggested.price.toLocaleString('es-CO')}</p>
                                        <span className="text-[9px] font-bold text-muted-foreground uppercase">Recomendado para ti</span>
                                      </div>
                                    </div>
                                  )}

                                  <div className="grid grid-cols-2 gap-2 mt-3">
                                      <Button 
                                          size="sm" 
                                          className="w-full font-black h-10 gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white border-none shadow-md transition-all active:scale-95" 
                                          onClick={() => suggested ? handleAcceptSuggestion(msg) : handleAddOnlyOriginal(msg)}
                                      >
                                          <CheckCircle2 className="h-4 w-4" /> Agregar
                                      </Button>
                                      <Button 
                                          size="sm" 
                                          variant="outline" 
                                          className="w-full font-bold h-10 gap-2 rounded-xl bg-white border-emerald-100 text-emerald-700 hover:bg-emerald-50 transition-all active:scale-95" 
                                          onClick={() => handleAddOnlyOriginal(msg)}
                                      >
                                          No, gracias
                                      </Button>
                                  </div>
                              </motion.div>
                          )}
                      </div>
                  )})}`,
      replace: `                  {messages.map((msg, i) => {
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
                                      <p className="text-xs font-black text-emerald-600 mt-0.5">\${suggested.price.toLocaleString('es-CO')}</p>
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
                  )})}`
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
      label: 'Pasar cartItems a PublicMenuChatWidget',
      find: `            <PublicMenuChatWidget 
                businessId={pageData.resolvedBusinessId!} 
                products={pageData.products || []}
                onAddToCart={handleAddToCart}
                onApplyCoupon={handleApplyCouponFromChat}
            />`,
      replace: `            <PublicMenuChatWidget 
                businessId={pageData.resolvedBusinessId!} 
                products={pageData.products || []}
                cartItems={cartItems}
                onAddToCart={handleAddToCart}
                onApplyCoupon={handleApplyCouponFromChat}
            />`
    }
  ]);
  filesToWrite.push({ file, updated });
}

console.log('\n=== APLICANDO CAMBIOS QUIRÚRGICOS ===');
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
