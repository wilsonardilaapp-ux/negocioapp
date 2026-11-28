const fs = require('fs');
const path = require('path');

const rel = 'src/components/catalogo/catalog-header-form.tsx';
const abs = path.join(process.cwd(), rel);
if (!fs.existsSync(abs)) {
  throw new Error('No se encontró ' + rel);
}

const original = fs.readFileSync(abs, 'utf8');

// Respaldo .bak junto al archivo y copia en _backups/
fs.writeFileSync(`${abs}.bak`, original, 'utf8');
const ts = new Date().toISOString().replace(/[:.]/g, '-');
const archivePath = path.join(process.cwd(), '_backups', `banner_text_${ts}`, 'catalog-header-form.tsx.bak');
fs.mkdirSync(path.dirname(archivePath), { recursive: true });
fs.writeFileSync(archivePath, original, 'utf8');
console.log(`✓ Respaldo creado: ${rel}.bak`);

const target = `                dimensions="1920 × 120 px (desktop)"
                description="Dimensiones recomendadas"`;

const replacement = `                dimensions="1200 × 240 px (proporción 5:1)"
                description="Fondo blanco o del color de tu marca. Logo centrado."`;

if (!original.includes(target)) {
  throw new Error('No se encontró el bloque exacto de textos en catalog-header-form.tsx. Abortando.');
}

const updated = original.replace(target, replacement);
fs.writeFileSync(abs, updated, 'utf8');
console.log(`✓ Textos actualizados en: ${rel}`);
