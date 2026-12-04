const fs = require('fs');
for (const file of ['src/models/cart.ts', 'src/services/promotion-service.ts']) {
  console.log(`\n=== ${file} ===`);
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((l, i) => console.log(`${String(i + 1).padStart(4, ' ')} | ${l}`));
}
