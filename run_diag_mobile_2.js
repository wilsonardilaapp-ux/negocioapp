const fs = require('fs');

function dump(file) {
  if (!fs.existsSync(file)) { console.log(`\n[NO EXISTE: ${file}]`); return; }
  console.log(`\n=== ARCHIVO: ${file} ===`);
  fs.readFileSync(file, 'utf8').split('\n').forEach((l, i) => {
    console.log(`${String(i + 1).padStart(3, ' ')}: ${l}`);
  });
}

dump('src/components/ui/tabs.tsx');
dump('src/components/catalogo/SocialProofBadge.tsx');
dump('src/components/public-menu-chatbot/PublicMenuChatWidget.tsx');
['tailwind.config.ts', 'tailwind.config.js', 'tailwind.config.mjs', 'package.json'].forEach(dump);
