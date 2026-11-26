const fs = require('fs');
const { execSync } = require('child_process');

console.log('=== 1. GIT SHOW 9be5a2c ===');
console.log(execSync('git show 9be5a2c -- src/', { encoding: 'utf8' }));

console.log('\n=== 2. GIT SHOW 6ce4984 ===');
console.log(execSync('git show 6ce4984 -- src/', { encoding: 'utf8' }));

function dump(file) {
  if (!fs.existsSync(file)) return;
  console.log(`\n=== ARCHIVO: ${file} ===`);
  fs.readFileSync(file, 'utf8').split('\n').forEach((l, i) => {
    console.log(`${String(i + 1).padStart(3, ' ')}: ${l}`);
  });
}

dump('src/actions/share-cards-actions.ts');
