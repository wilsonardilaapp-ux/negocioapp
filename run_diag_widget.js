const fs = require('fs');

function printLines(file, start = 1, end = 9999) {
  console.log(`\n==================== ${file} (L${start}-${end}) ====================`);
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.slice(start - 1, end).forEach((l, i) => {
    console.log(`${String(start + i).padStart(4, ' ')} | ${l}`);
  });
}

printLines('src/components/public-menu-chatbot/PublicMenuChatWidget.tsx', 1, 400);
printLines('src/ai/flows/public-menu-chatbot-flow.ts', 1, 30);
printLines('src/app/(public)/catalog/[businessId]/page.tsx', 780, 840);
printLines('src/components/suggestions/suggestion-modal.tsx', 1, 120);
