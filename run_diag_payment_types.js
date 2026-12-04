const fs = require('fs');
for (const file of ['src/models/payment-settings.ts', 'src/models/promotion.ts', 'src/models/landing-page.ts']) {
  console.log(`\n=== ${file} ===`);
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.slice(0, 90).forEach((l, i) => console.log(`${String(i + 1).padStart(4, ' ')} | ${l}`));
}
