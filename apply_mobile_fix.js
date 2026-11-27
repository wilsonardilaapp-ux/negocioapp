const fs = require('fs');
const path = require('path');

const TIMESTAMP = new Date().toISOString().replace(/[:.]/g, '-');
const BACKUP_DIR = path.join(process.cwd(), '_backups', `mobile_fix_${TIMESTAMP}`);

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) fs.mkdirSync(dirPath, { recursive: true });
}

function backupFile(relPath) {
  const absPath = path.join(process.cwd(), relPath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`Archivo no encontrado: ${relPath}`);
  }
  const content = fs.readFileSync(absPath, 'utf8');
  fs.writeFileSync(`${absPath}.bak`, content, 'utf8');
  const archivePath = path.join(BACKUP_DIR, `${relPath}.bak`);
  ensureDir(path.dirname(archivePath));
  fs.writeFileSync(archivePath, content, 'utf8');
  console.log(`✓ Respaldo creado: ${relPath}.bak`);
  return content;
}

function replaceExact(content, search, replacement, label) {
  if (!content.includes(search)) {
    throw new Error(`No se encontró el bloque esperado para [${label}]. Abortando modificación.`);
  }
  return content.replace(search, replacement);
}

console.log('====================================================');
console.log('  APLICANDO AJUSTES RESPONSIVE MÓVIL + RESPALDOS .bak');
console.log('====================================================');

// 1. src/app/layout.tsx
{
  const rel = 'src/app/layout.tsx';
  let txt = backupFile(rel);
  txt = replaceExact(
    txt,
    `import type { Metadata } from 'next';`,
    `import type { Metadata, Viewport } from 'next';`,
    'layout.tsx import Viewport'
  );
  txt = replaceExact(
    txt,
    `export default function RootLayout({`,
    `export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({`,
    'layout.tsx export viewport'
  );
  fs.writeFileSync(rel, txt, 'utf8');
  console.log(`✓ Actualizado: ${rel}`);
}

// 2. src/app/(public)/layout.tsx
{
  const rel = 'src/app/(public)/layout.tsx';
  let txt = backupFile(rel);
  txt = replaceExact(
    txt,
    `<div className="flex flex-col min-h-screen">`,
    `<div className="flex flex-col min-h-dvh">`,
    'public/layout.tsx min-h-dvh'
  );
  fs.writeFileSync(rel, txt, 'utf8');
  console.log(`✓ Actualizado: ${rel}`);
}

// 3. src/app/globals.css
{
  const rel = 'src/app/globals.css';
  let txt = backupFile(rel);
  if (!txt.includes('.no-scrollbar')) {
    txt = txt + `
@layer utilities {
  .no-scrollbar::-webkit-scrollbar {
    display: none;
  }
  .no-scrollbar {
    -ms-overflow-style: none;
    scrollbar-width: none;
  }
}
`;
    fs.writeFileSync(rel, txt, 'utf8');
    console.log(`✓ Actualizado: ${rel}`);
  } else {
    console.log(`- ${rel} ya contiene .no-scrollbar.`);
  }
}

// 4. src/components/catalogo/catalog-header.tsx
{
  const rel = 'src/components/catalogo/catalog-header.tsx';
  let txt = backupFile(rel);
  txt = replaceExact(
    txt,
    `      {banner.mediaUrl && (
        <div className="relative h-[120px] w-full overflow-hidden bg-muted">
          <Image 
            src={banner.mediaUrl} 
            alt="Banner" 
            fill 
            priority
            className="object-cover" 
          />
        </div>
      )}`,
    `      {banner.mediaUrl && (
        <div className="relative aspect-[16/5] min-h-[100px] sm:min-h-[120px] md:aspect-auto md:h-[120px] w-full overflow-hidden bg-muted">
          <Image 
            src={banner.mediaUrl} 
            alt="Banner" 
            fill 
            priority
            sizes="100vw"
            className="object-contain md:object-cover" 
          />
        </div>
      )}`,
    'catalog-header banner'
  );
  txt = replaceExact(
    txt,
    `          {/* Branding & Info Principal */}
          <div className="flex items-center gap-3">
            {businessInfo.logoURL && (
               <div className="relative h-10 w-10 rounded-full overflow-hidden border shrink-0 bg-gray-50">
                  <Image src={businessInfo.logoURL} alt={businessInfo.name} fill className="object-cover" />
               </div>
            )}
            <div className="flex flex-col">
              <h1 className="text-lg font-black text-gray-900 tracking-tight leading-none mb-1">
                {businessInfo.name}
              </h1>
              {businessInfo.address && (
                <div className="flex items-center gap-1 text-[10px] font-bold text-muted-foreground uppercase">
                  <MapPin className="h-2.5 w-2.5 text-primary" />
                  {businessInfo.address}
                </div>
              )}
            </div>
          </div>

          {/* Teléfonos y Redes (Slim Layout) */}
          <div className="flex flex-wrap items-center gap-4">`,
    `          {/* Branding & Info Principal */}
          <div className="flex items-center gap-3 min-w-0 flex-1 sm:flex-initial">
            {businessInfo.logoURL && (
               <div className="relative h-10 w-10 rounded-full overflow-hidden border shrink-0 bg-gray-50">
                  <Image src={businessInfo.logoURL} alt={businessInfo.name} fill className="object-cover" />
               </div>
            )}
            <div className="flex flex-col min-w-0">
              <h1 className="text-lg font-black text-gray-900 tracking-tight leading-tight mb-1 break-words">
                {businessInfo.name}
              </h1>
              {businessInfo.address && (
                <div className="flex items-start gap-1 text-[10px] font-bold text-muted-foreground uppercase break-words">
                  <MapPin className="h-2.5 w-2.5 text-primary shrink-0 mt-0.5" />
                  <span className="break-words">{businessInfo.address}</span>
                </div>
              )}
            </div>
          </div>

          {/* Teléfonos y Redes (Slim Layout) */}
          <div className="flex flex-wrap items-center gap-3 sm:gap-4 min-w-0 max-w-full">`,
    'catalog-header branding'
  );
  txt = replaceExact(
    txt,
    `<div className="flex items-center gap-2 pl-4 border-l border-muted-foreground/20">`,
    `<div className="flex flex-wrap items-center gap-2 pl-0 border-l-0 sm:pl-4 sm:border-l border-muted-foreground/20">`,
    'catalog-header socials'
  );
  fs.writeFileSync(rel, txt, 'utf8');
  console.log(`✓ Actualizado: ${rel}`);
}

// 5. src/components/catalogo/public-product-card.tsx
{
  const rel = 'src/components/catalogo/public-product-card.tsx';
  let txt = backupFile(rel);
  txt = replaceExact(
    txt,
    `<Card className="flex flex-col self-start overflow-hidden hover:shadow-xl transition-all duration-300 border-gray-100 group relative">`,
    `<Card className="w-full min-w-0 flex flex-col self-start overflow-hidden hover:shadow-xl transition-all duration-300 border-gray-100 group relative">`,
    'public-product-card Card'
  );
  txt = replaceExact(
    txt,
    `          <Image 
            src={product.images[0]} 
            alt={product.name} 
            fill 
            sizes="(max-width: 768px) 100vw, 33vw"
            className="object-cover transition-transform duration-500 group-hover:scale-110"
          />`,
    `          <Image 
            src={product.images[0]} 
            alt={product.name} 
            fill 
            sizes="(max-width: 640px) 100vw, (max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="object-contain p-1 md:p-0 md:object-cover transition-transform duration-500 group-hover:scale-110"
          />`,
    'public-product-card Image'
  );
  txt = replaceExact(
    txt,
    `      <CardContent className="p-4 flex-grow space-y-2">
        <div className="flex justify-between items-start gap-2">
            <CardTitle className="text-base font-bold line-clamp-2 min-h-[2.5rem]">{product.name}</CardTitle>
        </div>
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
             <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />
             <span className="font-bold text-gray-700">{product.rating.toFixed(1)}</span>
             <span>({product.ratingCount})</span>
             <span className="mx-2">•</span>
             <span className="capitalize">{product.category}</span>
        </div>
        <p className="text-sm text-gray-500 line-clamp-2">
            {stripHtml(product.description || '')}
        </p>`,
    `      <CardContent className="p-4 flex-grow space-y-2 min-w-0">
        <div className="flex justify-between items-start gap-2 min-w-0">
            <CardTitle className="text-base font-bold line-clamp-2 min-h-[2.5rem] break-words min-w-0">{product.name}</CardTitle>
        </div>
        <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground min-w-0">
             <Star className="h-3 w-3 fill-yellow-400 text-yellow-400 shrink-0" />
             <span className="font-bold text-gray-700">{product.rating.toFixed(1)}</span>
             <span>({product.ratingCount})</span>
             <span className="mx-2">•</span>
             <span className="capitalize truncate max-w-full">{product.category}</span>
        </div>
        <p className="text-sm text-gray-500 line-clamp-2 break-words">
            {stripHtml(product.description || '')}
        </p>`,
    'public-product-card CardContent'
  );
  txt = replaceExact(
    txt,
    `      <CardFooter className="p-4 pt-0 gap-2">
        <Button variant="outline" size="sm" className="flex-1" onClick={onView}>
            <Eye className="mr-2 h-4 w-4" /> Ver
        </Button>
        <Button size="sm" className="flex-1 font-bold" onClick={onBuy}>
            Comprar
        </Button>
      </CardFooter>`,
    `      <CardFooter className="p-4 pt-0 gap-2">
        <Button variant="outline" size="sm" className="flex-1 min-h-[44px] sm:min-h-0" onClick={onView}>
            <Eye className="mr-2 h-4 w-4" /> Ver
        </Button>
        <Button size="sm" className="flex-1 font-bold min-h-[44px] sm:min-h-0" onClick={onBuy}>
            Comprar
        </Button>
      </CardFooter>`,
    'public-product-card CardFooter'
  );
  fs.writeFileSync(rel, txt, 'utf8');
  console.log(`✓ Actualizado: ${rel}`);
}

// 6. src/components/catalogo/SocialProofBadge.tsx
{
  const rel = 'src/components/catalogo/SocialProofBadge.tsx';
  let txt = backupFile(rel);
  txt = replaceExact(
    txt,
    `className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-orange-50 dark:bg-orange-950/40 border border-orange-200/60 dark:border-orange-900/40 text-[11px] font-semibold text-orange-700 dark:text-orange-300 w-fit"`,
    `className="inline-flex flex-wrap items-center gap-1.5 px-2 py-0.5 rounded-full bg-orange-50 dark:bg-orange-950/40 border border-orange-200/60 dark:border-orange-900/40 text-[11px] font-semibold text-orange-700 dark:text-orange-300 w-fit max-w-full"`,
    'SocialProofBadge sales'
  );
  txt = replaceExact(
    txt,
    `className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/40 border border-blue-200/60 dark:border-blue-900/40 text-[11px] font-semibold text-blue-700 dark:text-blue-300 w-fit"`,
    `className="inline-flex flex-wrap items-center gap-1.5 px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/40 border border-blue-200/60 dark:border-blue-900/40 text-[11px] font-semibold text-blue-700 dark:text-blue-300 w-fit max-w-full"`,
    'SocialProofBadge viewers'
  );
  fs.writeFileSync(rel, txt, 'utf8');
  console.log(`✓ Actualizado: ${rel}`);
}

// 7. src/app/(public)/catalog/[businessId]/page.tsx
{
  const rel = 'src/app/(public)/catalog/[businessId]/page.tsx';
  let txt = backupFile(rel);
  txt = replaceExact(
    txt,
    `<div className="flex h-screen w-full items-center justify-center bg-gray-50 p-4 text-center">`,
    `<div className="flex h-dvh w-full items-center justify-center bg-gray-50 p-4 text-center">`,
    'catalog page loading h-dvh'
  );
  txt = replaceExact(
    txt,
    `<div className="flex h-screen w-full flex-col items-center justify-center bg-gray-50 p-4 text-center">`,
    `<div className="flex h-dvh w-full flex-col items-center justify-center bg-gray-50 p-4 text-center">`,
    'catalog page error h-dvh'
  );
  txt = replaceExact(
    txt,
    `<div className="bg-muted/40 min-h-screen pb-20">`,
    `<div className="bg-muted/40 min-h-dvh pb-28 sm:pb-20 overflow-x-clip">`,
    'catalog page wrapper'
  );
  txt = replaceExact(
    txt,
    `                                                priority
                                                sizes="100vw" 
                                                className="object-cover" 
                                            />`,
    `                                                priority
                                                sizes="100vw" 
                                                className="object-contain md:object-cover" 
                                            />`,
    'catalog page carousel image'
  );
  txt = replaceExact(
    txt,
    `<p className="text-white text-xl md:text-5xl font-black text-center drop-shadow-xl animate-in fade-in zoom-in duration-700">`,
    `<p className="text-white text-xl md:text-5xl font-black text-center drop-shadow-xl animate-in fade-in zoom-in duration-700 break-words max-w-full">`,
    'catalog page carousel slogan'
  );
  txt = replaceExact(
    txt,
    `                    <div className="flex justify-center mb-8 sticky top-4 z-40">
                        <TabsList className="bg-white shadow-xl border rounded-full p-1 h-14 overflow-x-auto no-scrollbar max-w-full">
                            <TabsTrigger value="menu" className="rounded-full px-6 gap-2 font-bold data-[state=active]:bg-primary data-[state=active]:text-white">
                                <LayoutGrid className="h-4 w-4" /> Menú
                            </TabsTrigger>
                            {isPromotionsActive && (
                                <TabsTrigger value="coupons" className="rounded-full px-6 gap-2 font-bold data-[state=active]:bg-primary data-[state=active]:text-white">
                                    <Ticket className="h-4 w-4" /> Cupones
                                </TabsTrigger>
                            )}
                            {isReservasActive && (
                                <TabsTrigger value="reservas" className="rounded-full px-6 gap-2 font-bold data-[state=active]:bg-primary data-[state=active]:text-white">
                                    <Calendar className="h-4 w-4" /> Reservar
                                </TabsTrigger>
                            )}
                            <TabsTrigger value="reviews" className="rounded-full px-6 gap-2 font-bold data-[state=active]:bg-primary data-[state=active]:text-white">
                                <Star className="h-4 w-4" /> Reseñas
                            </TabsTrigger>
                            {isLoyaltyActive && (
                                <TabsTrigger value="puntos" className="rounded-full px-6 gap-2 font-bold data-[state=active]:bg-primary data-[state=active]:text-white">
                                    <Award className="h-4 w-4" /> Mis Puntos
                                </TabsTrigger>
                            )}
                        </TabsList>
                    </div>`,
    `                    <div className="flex justify-center mb-8 sticky top-4 z-40 w-full">
                        <TabsList className="justify-start sm:justify-center w-full sm:w-auto bg-white shadow-xl border rounded-full p-1 min-h-[52px] h-auto sm:h-14 overflow-x-auto no-scrollbar max-w-full">
                            <TabsTrigger value="menu" className="flex-shrink-0 whitespace-nowrap min-h-[44px] sm:min-h-0 rounded-full px-4 sm:px-6 gap-2 font-bold data-[state=active]:bg-primary data-[state=active]:text-white">
                                <LayoutGrid className="h-4 w-4" /> Menú
                            </TabsTrigger>
                            {isPromotionsActive && (
                                <TabsTrigger value="coupons" className="flex-shrink-0 whitespace-nowrap min-h-[44px] sm:min-h-0 rounded-full px-4 sm:px-6 gap-2 font-bold data-[state=active]:bg-primary data-[state=active]:text-white">
                                    <Ticket className="h-4 w-4" /> Cupones
                                </TabsTrigger>
                            )}
                            {isReservasActive && (
                                <TabsTrigger value="reservas" className="flex-shrink-0 whitespace-nowrap min-h-[44px] sm:min-h-0 rounded-full px-4 sm:px-6 gap-2 font-bold data-[state=active]:bg-primary data-[state=active]:text-white">
                                    <Calendar className="h-4 w-4" /> Reservar
                                </TabsTrigger>
                            )}
                            <TabsTrigger value="reviews" className="flex-shrink-0 whitespace-nowrap min-h-[44px] sm:min-h-0 rounded-full px-4 sm:px-6 gap-2 font-bold data-[state=active]:bg-primary data-[state=active]:text-white">
                                <Star className="h-4 w-4" /> Reseñas
                            </TabsTrigger>
                            {isLoyaltyActive && (
                                <TabsTrigger value="puntos" className="flex-shrink-0 whitespace-nowrap min-h-[44px] sm:min-h-0 rounded-full px-4 sm:px-6 gap-2 font-bold data-[state=active]:bg-primary data-[state=active]:text-white">
                                    <Award className="h-4 w-4" /> Mis Puntos
                                </TabsTrigger>
                            )}
                        </TabsList>
                    </div>`,
    'catalog page tabs'
  );
  txt = replaceExact(
    txt,
    `                        {categoriesList.length > 2 && (
                            <div className="flex items-center gap-4 overflow-x-auto pb-4 no-scrollbar">
                                {categoriesList.map((cat) => (
                                    <button
                                        key={cat}
                                        onClick={() => setSelectedCategory(cat)}
                                        className={cn(
                                            "rounded-full px-6 h-10 font-bold transition-all shrink-0 border",`,
    `                        {categoriesList.length > 2 && (
                            <div className="flex items-center gap-2.5 sm:gap-4 overflow-x-auto py-1 px-1 pb-4 no-scrollbar">
                                {categoriesList.map((cat) => (
                                    <button
                                        key={cat}
                                        onClick={() => setSelectedCategory(cat)}
                                        className={cn(
                                            "rounded-full px-4 sm:px-6 min-h-[44px] sm:min-h-0 sm:h-10 font-bold whitespace-nowrap transition-all shrink-0 border",`,
    'catalog page categories'
  );
  txt = replaceExact(
    txt,
    `<Button asChild className="w-full h-16 rounded-2xl text-lg font-black uppercase tracking-widest shadow-xl">`,
    `<Button asChild className="w-full min-h-[48px] h-auto py-3.5 sm:py-0 sm:h-16 rounded-2xl text-base sm:text-lg font-black uppercase tracking-widest shadow-xl">`,
    'catalog page reservas button'
  );
  fs.writeFileSync(rel, txt, 'utf8');
  console.log(`✓ Actualizado: ${rel}`);
}

// 8. src/components/public-menu-chatbot/PublicMenuChatWidget.tsx
{
  const rel = 'src/components/public-menu-chatbot/PublicMenuChatWidget.tsx';
  let txt = backupFile(rel);
  txt = replaceExact(
    txt,
    `<div className={cn("fixed z-[100] flex flex-col items-end", businessId === 'platform-bot' ? 'bottom-28' : 'bottom-6', config.position === 'bottom-left' ? 'left-6' : 'right-6')}>
      <AnimatePresence>
        {isOpen && (
          <motion.div initial={{ opacity: 0, scale: 0.9, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9, y: 20 }} className="w-[320px] sm:w-[380px] h-[500px] mb-4 shadow-2xl flex flex-col border-2 overflow-hidden bg-background rounded-3xl">`,
    `<div className={cn("fixed z-[100] flex flex-col items-end max-w-[calc(100vw-2rem)]", businessId === 'platform-bot' ? 'bottom-28' : 'bottom-[max(1rem,env(safe-area-inset-bottom))] sm:bottom-6', config.position === 'bottom-left' ? 'left-4 sm:left-6' : 'right-4 sm:right-6')}>
      <AnimatePresence>
        {isOpen && (
          <motion.div initial={{ opacity: 0, scale: 0.9, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9, y: 20 }} className="w-[calc(100vw-2rem)] max-w-[380px] sm:w-[380px] h-[min(500px,70dvh)] sm:h-[500px] mb-4 shadow-2xl flex flex-col border-2 overflow-hidden bg-background rounded-3xl">`,
    'PublicMenuChatWidget container'
  );
  txt = replaceExact(
    txt,
    `<Button size="lg" className={cn("rounded-full h-16 w-16 shadow-xl hover:scale-105 transition-transform overflow-hidden", config.avatarUrl && !isOpen ? "p-0" : "")} style={{ backgroundColor: config.buttonColor }} onClick={() => setIsOpen(!isOpen)}>`,
    `<Button size="lg" className={cn("rounded-full h-14 w-14 sm:h-16 sm:w-16 shadow-xl hover:scale-105 transition-transform overflow-hidden", config.avatarUrl && !isOpen ? "p-0" : "")} style={{ backgroundColor: config.buttonColor }} onClick={() => setIsOpen(!isOpen)}>`,
    'PublicMenuChatWidget FAB'
  );
  fs.writeFileSync(rel, txt, 'utf8');
  console.log(`✓ Actualizado: ${rel}`);
}

console.log('\n====================================================');
console.log('  AJUSTES APLICADOS CON ÉXITO');
console.log('====================================================');
