const fs = require('fs');
const lines = fs.readFileSync('src/app/(public)/catalog/[businessId]/page.tsx', 'utf8').split('\n');
console.log('=== IMPORTS (1-25) ===');
lines.slice(0, 25).forEach((l, i) => console.log(`${String(i + 1).padStart(3, ' ')}: ${l}`));
console.log('\n=== CHIPS Y GRID (545-585) ===');
lines.slice(544, 585).forEach((l, i) => console.log(`${String(545 + i).padStart(3, ' ')}: ${l}`));
