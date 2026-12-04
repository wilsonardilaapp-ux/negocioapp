const fs = require('fs');

function printLines(file, start, end) {
  console.log(`\n==================== ${file} (L${start}-${end}) ====================`);
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.slice(start - 1, end).forEach((l, i) => {
    console.log(`${String(start + i).padStart(4, ' ')} | ${l}`);
  });
}

printLines('src/app/(dashboard)/dashboard/cupones/page.tsx', 300, 610);
printLines('src/app/(public)/catalog/[businessId]/page.tsx', 525, 675);
