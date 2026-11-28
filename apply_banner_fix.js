const fs = require('fs');
const path = require('path');

const rel = 'src/components/catalogo/catalog-header.tsx';
const abs = path.join(process.cwd(), rel);
if (!fs.existsSync(abs)) {
  throw new Error('No se encontró ' + rel);
}

const original = fs.readFileSync(abs, 'utf8');

// 1. Respaldo .bak junto al archivo y copia en _backups/
fs.writeFileSync(`${abs}.bak`, original, 'utf8');
const ts = new Date().toISOString().replace(/[:.]/g, '-');
const archivePath = path.join(process.cwd(), '_backups', `banner_fix_${ts}`, 'catalog-header.tsx.bak');
fs.mkdirSync(path.dirname(archivePath), { recursive: true });
fs.writeFileSync(archivePath, original, 'utf8');
console.log(`✓ Respaldo creado: ${rel}.bak`);

// 2. Reemplazo exacto SOLO del bloque del banner
const target = `      {banner.mediaUrl && (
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
      )}`;

const replacement = `      {banner.mediaUrl && (
        <div className="flex w-full justify-center overflow-hidden bg-white">
          <Image 
            src={banner.mediaUrl} 
            alt="Banner" 
            width={1710}
            height={240}
            priority
            sizes="100vw"
            className="block h-auto w-auto max-w-full max-h-[56px] sm:max-h-[80px] md:max-h-[110px] object-contain" 
          />
        </div>
      )}`;

if (!original.includes(target)) {
  throw new Error('No se encontró el bloque exacto del banner en catalog-header.tsx. Abortando.');
}

const updated = original.replace(target, replacement);
fs.writeFileSync(abs, updated, 'utf8');
console.log(`✓ Actualizado solo el bloque del banner en: ${rel}`);
