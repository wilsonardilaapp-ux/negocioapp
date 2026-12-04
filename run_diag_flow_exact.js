const fs = require('fs');
const lines = fs.readFileSync('src/ai/flows/public-menu-chatbot-flow.ts', 'utf8').split(/\r?\n/);
lines.slice(164).forEach((l, i) => console.log(`${String(165 + i).padStart(4, ' ')} | ${l}`));
