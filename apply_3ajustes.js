const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const TIMESTAMP = new Date().toISOString().replace(/[:.]/g, '-');
const BACKUP_DIR = path.join(process.cwd(), '_backups', `3ajustes_${TIMESTAMP}`);

function backupFile(relPath) {
  const abs = path.join(process.cwd(), relPath);
  if (!fs.existsSync(abs)) throw new Error(`No existe: ${relPath}`);
  const content = fs.readFileSync(abs, 'utf8');
  fs.writeFileSync(`${abs}.bak`, content, 'utf8');
  const archive = path.join(BACKUP_DIR, `${relPath}.bak`);
  fs.mkdirSync(path.dirname(archive), { recursive: true });
  fs.writeFileSync(archive, content, 'utf8');
  console.log(`✓ Respaldo creado: ${relPath}.bak`);
  return content;
}

function replaceExact(content, search, replacement, label) {
  if (!content.includes(search)) {
    throw new Error(`No se encontró bloque exacto para [${label}]. Abortando.`);
  }
  return content.replace(search, replacement);
}

// ---------------------------------------------------------
// 1. src/components/catalogo/catalog-header-form.tsx
// ---------------------------------------------------------
{
  const rel = 'src/components/catalogo/catalog-header-form.tsx';
  let txt = backupFile(rel);

  txt = replaceExact(
    txt,
    `            <MediaUploader
                mediaUrl={localData.banner.mediaUrl}
                mediaType={localData.banner.mediaType}
                onUpload={handleBannerUpload}
                onRemove={() => setLocalData(prevData => ({ ...prevData, banner: { mediaUrl: null, mediaType: null } }))}
                aspectRatio="aspect-[1920/120]"
                dimensions="1200 × 240 px (proporción 5:1)"
                description="Fondo blanco o del color de tu marca. Logo centrado."
            />`,
    `            <MediaUploader
                mediaUrl={localData.banner.mediaUrl}
                mediaType={localData.banner.mediaType}
                onUpload={handleBannerUpload}
                onRemove={() => setLocalData(prevData => ({ ...prevData, banner: { mediaUrl: null, mediaType: null } }))}
                aspectRatio="aspect-[1920/120]"
                dimensions="1200 × 240 px (proporción 5:1)"
                description="Fondo blanco o del color de tu marca. Logo centrado."
                isBannerPreview
            />`,
    'catalog-header-form isBannerPreview prop'
  );

  txt = replaceExact(
    txt,
    `const MediaUploader = ({
    mediaUrl,
    mediaType,
    onUpload,
    onRemove,
    aspectRatio = 'aspect-[3/1]',
    dimensions,
    description,
    isAvatar = false,
  }: {
    mediaUrl: string | null;
    mediaType: 'image' | 'video' | null;
    onUpload: (file: File) => void;
    onRemove?: () => void;
    aspectRatio?: string;
    dimensions?: string;
    description?: string;
    isAvatar?: boolean;
  }) => {
    const [isUploading, setIsUploading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;

      setIsUploading(true);
      await onUpload(file);
      setIsUploading(false);
    };

    return (
      <div className="space-y-2">
        <div className={\`relative w-full border-2 border-dashed rounded-lg flex items-center justify-center text-center p-4 group \${aspectRatio} \${isAvatar ? 'rounded-full' : ''}\`}>
          {isUploading ? (
            <div className="flex flex-col items-center">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              <p className="mt-2 text-sm text-muted-foreground">Procesando...</p>
            </div>
          ) : mediaUrl ? (
            <>
              {mediaType === 'image' && <Image src={mediaUrl} alt="Banner" fill sizes="100%" className={isAvatar ? 'object-cover rounded-full' : 'object-cover rounded-md'} />}`,
    `const MediaUploader = ({
    mediaUrl,
    mediaType,
    onUpload,
    onRemove,
    aspectRatio = 'aspect-[3/1]',
    dimensions,
    description,
    isAvatar = false,
    isBannerPreview = false,
  }: {
    mediaUrl: string | null;
    mediaType: 'image' | 'video' | null;
    onUpload: (file: File) => void;
    onRemove?: () => void;
    aspectRatio?: string;
    dimensions?: string;
    description?: string;
    isAvatar?: boolean;
    isBannerPreview?: boolean;
  }) => {
    const [isUploading, setIsUploading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;

      setIsUploading(true);
      await onUpload(file);
      setIsUploading(false);
    };

    const useContainBannerPreview = Boolean(isBannerPreview && mediaUrl && mediaType === 'image');

    return (
      <div className="space-y-2">
        <div className={useContainBannerPreview ? 'relative w-full border-2 border-dashed rounded-lg flex justify-center overflow-hidden bg-white group' : \`relative w-full border-2 border-dashed rounded-lg flex items-center justify-center text-center p-4 group \${aspectRatio} \${isAvatar ? 'rounded-full' : ''}\`}>
          {isUploading ? (
            <div className="flex flex-col items-center">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              <p className="mt-2 text-sm text-muted-foreground">Procesando...</p>
            </div>
          ) : mediaUrl ? (
            <>
              {mediaType === 'image' && (
                useContainBannerPreview ? (
                  <div className="flex w-full justify-center overflow-hidden bg-white cursor-pointer" onClick={() => fileInputRef.current?.click()}>
                    <Image
                      src={mediaUrl}
                      alt="Banner"
                      width={1710}
                      height={240}
                      sizes="100vw"
                      className="block h-auto w-auto max-w-full max-h-[110px] object-contain"
                    />
                  </div>
                ) : (
                  <Image src={mediaUrl} alt="Banner" fill sizes="100%" className={isAvatar ? 'object-cover rounded-full' : 'object-cover rounded-md'} />
                )
              )}`,
    'catalog-header-form MediaUploader'
  );

  fs.writeFileSync(rel, txt, 'utf8');
  console.log(`\n=== DIFF 1: ${rel} ===`);
  console.log(execSync(`git diff "${rel}"`, { encoding: 'utf8' }));
}

// ---------------------------------------------------------
// 2. src/components/catalogo/public-product-card.tsx
// ---------------------------------------------------------
{
  const rel = 'src/components/catalogo/public-product-card.tsx';
  let txt = backupFile(rel);

  txt = replaceExact(
    txt,
    `      {product.images?.[0] && (
        <div 
          className="relative aspect-square w-full cursor-pointer overflow-hidden bg-muted"
          onClick={onView}
        >
          <Image 
            src={product.images[0]} 
            alt={product.name} 
            fill 
            sizes="(max-width: 640px) 100vw, (max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="object-contain p-1 md:p-0 md:object-cover transition-transform duration-500 group-hover:scale-110"
          />
        </div>
      )}`,
    `      {product.images?.[0] && (
        <div 
          className="relative aspect-[4/3] w-full cursor-pointer overflow-hidden bg-white"
          onClick={onView}
        >
          <Image 
            src={product.images[0]} 
            alt={product.name} 
            fill 
            sizes="(max-width: 640px) 100vw, (max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="object-contain p-1 transition-transform duration-500 group-hover:scale-110"
          />
        </div>
      )}`,
    'public-product-card aspect-[4/3] object-contain'
  );

  fs.writeFileSync(rel, txt, 'utf8');
  console.log(`\n=== DIFF 2: ${rel} ===`);
  console.log(execSync(`git diff "${rel}"`, { encoding: 'utf8' }));
}

// ---------------------------------------------------------
// 3. src/app/(public)/catalog/[businessId]/page.tsx
// ---------------------------------------------------------
{
  const rel = 'src/app/(public)/catalog/[businessId]/page.tsx';
  let txt = backupFile(rel);

  txt = replaceExact(
    txt,
    `<div className="flex justify-center mb-8 sticky top-4 z-40 w-full">`,
    `<div className="flex justify-center mb-4 sm:mb-8 sticky top-4 z-40 w-full">`,
    'catalog page tabs mb-4 sm:mb-8'
  );

  txt = replaceExact(
    txt,
    `<TabsContent value="menu" className="animate-in fade-in duration-500 outline-none space-y-8">
                        {categoriesList.length > 2 && (
                            <div className="flex items-center gap-2.5 sm:gap-4 overflow-x-auto py-1 px-1 pb-4 no-scrollbar">`,
    `<TabsContent value="menu" className="animate-in fade-in duration-500 outline-none space-y-3 sm:space-y-8">
                        {categoriesList.length > 2 && (
                            <div className="flex items-center gap-2.5 sm:gap-4 overflow-x-auto py-1 px-1 pb-2 sm:pb-4 no-scrollbar">`,
    'catalog page menu spacing'
  );

  fs.writeFileSync(rel, txt, 'utf8');
  console.log(`\n=== DIFF 3: ${rel} ===`);
  console.log(execSync(`git diff "${rel}"`, { encoding: 'utf8' }));
}
