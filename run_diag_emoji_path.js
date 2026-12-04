const fs = require('fs');
const https = require('https');

const file = 'src/actions/chat-whatsapp-notification.ts';
const content = fs.readFileSync(file, 'utf8');
const lines = content.split(/\r?\n/);
console.log('=== Primeras 60 líneas de chat-whatsapp-notification.ts ===');
lines.slice(0, 60).forEach((l, i) => console.log(`${String(i + 1).padStart(4, ' ')} | ${l}`));

console.log('\n=== Test encodeURIComponent de escapes ===');
const testStr = '\uD83D\uDEF5 \uD83C\uDFEC \uD83D\uDC64 \uD83D\uDCF1 \uD83D\uDCCD \uD83D\uDED2 \uD83E\uDDFE \uD83D\uDCB0 \uD83D\uDCB3 \uD83D\uDE4F \u{1F389}';
console.log('encoded:', encodeURIComponent(testStr));

console.log('\n=== Test redirect HTTP de wa.me ===');
const req = https.request(
  'https://wa.me/573001234567?text=' + encodeURIComponent('\uD83D\uDEF5 NUEVO PEDIDO'),
  { method: 'HEAD' },
  (res) => {
    console.log('Status:', res.statusCode);
    console.log('Location:', res.headers.location);
  }
);
req.on('error', (e) => console.log('Error HEAD wa.me:', e.message));
req.end();
