const fs = require('fs');
const path = require('path');

const FILES_TO_READ = [
  'src/components/public-menu-chatbot/PublicMenuChatWidget.tsx',
  'src/ai/flows/public-menu-chatbot-flow.ts',
  'src/ai/flows/suggestion-flow.ts',
  'src/ai/flows/update-suggestion-metrics-flow.ts',
  'src/models/public-menu-chatbot.ts',
  'src/models/suggestion-io.ts',
  'src/models/suggestion-rule.ts',
  'src/components/suggestions/rule-form.tsx',
  'src/components/suggestions/rule-list.tsx'
];

for (const relPath of FILES_TO_READ) {
  console.log(`\n==================== FILE: ${relPath} ====================`);
  if (!fs.existsSync(relPath)) {
    console.log('(NO EXISTE)');
    continue;
  }
  const lines = fs.readFileSync(relPath, 'utf8').split(/\r?\n/);
  lines.forEach((line, i) => {
    console.log(`${String(i + 1).padStart(4, ' ')} | ${line}`);
  });
}

console.log('\n==================== IMPORTS / USOS EN src/ ====================');
const TARGET_TOKENS = [
  'PublicMenuChatWidget',
  'public-menu-chatbot-flow',
  'suggestion-flow',
  'getSuggestion',
  'updateSuggestionMetrics',
  'suggestionData'
];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', '.next', 'dist', 'build'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
      const content = fs.readFileSync(full, 'utf8');
      const lines = content.split(/\r?\n/);
      lines.forEach((l, idx) => {
        if (TARGET_TOKENS.some(t => l.includes(t))) {
          console.log(`${path.relative(process.cwd(), full)}:${idx + 1}: ${l.trim()}`);
        }
      });
    }
  }
}
walk(path.join(process.cwd(), 'src'));
console.log('\n==================== FIN LECTURA ====================');
