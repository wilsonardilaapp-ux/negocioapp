const fs = require('fs');
const path = require('path');
function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (!e.name.endsWith('.bak')) fs.renameSync(p, p + '.bak');
  }
}
if (fs.existsSync('_backups')) walk('_backups');
console.log('✓ Respaldos en _backups/ renombrados a .bak');
