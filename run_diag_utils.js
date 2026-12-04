const fs = require('fs');
const lines = fs.readFileSync('src/lib/utils.ts', 'utf8').split(/\r?\n/);
lines.forEach((l, i) => console.log(`${String(i + 1).padStart(4, ' ')} | ${l}`));
