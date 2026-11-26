const fs = require('fs');
const { execSync } = require('child_process');

console.log('=== 1. GIT SHOW 9be5a2c ===');
try { console.log(execSync('git show 9be5a2c', { encoding: 'utf8' })); } catch (e) { console.log(e.message); }

console.log('\n=== 2. GIT SHOW 6ce4984 ===');
try { console.log(execSync('git show 6ce4984', { encoding: 'utf8' })); } catch (e) { console.log(e.message); }

console.log('\n=== 3. GIT SHOW c568152 ===');
try { console.log(execSync('git show c568152', { encoding: 'utf8' })); } catch (e) { console.log(e.message); }

console.log('\n=== 4. MIDDLEWARE? ===');
['src/middleware.ts', 'middleware.ts'].forEach(f => {
  console.log(f, fs.existsSync(f) ? 'EXISTE' : 'NO');
});
