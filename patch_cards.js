const fs = require('fs');
const path = require('path');

console.log('====================================================');
console.log('       INICIO DE PARCHADO ADITIVO (.bak + UI)       ');
console.log('====================================================');

// 1. PARCHAR ShareCardsSection.tsx
const scPath = path.join(process.cwd(), 'src/components/share-cards/ShareCardsSection.tsx');
let scContent = fs.readFileSync(scPath, 'utf8');

// Crear backup si no existe
fs.writeFileSync(`${scPath}.bak`, scContent, 'utf8');
console.log('✓ RESPALDO CREADO: ShareCardsSection.tsx.bak');

if (!scContent.includes('PdfQrModal')) {
  scContent = scContent.replace(
    'import { QrDownloadMenu } from "./QrDownloadMenu";',
    'import { QrDownloadMenu } from "./QrDownloadMenu";\nimport { PdfQrModal } from "./PdfQrModal";'
  );

  scContent = scContent.replace(
    'const { toast } = useToast();',
    'const { toast } = useToast();\n  const [pdfTarget, setPdfTarget] = useState<{ url: string; name: string } | null>(null);'
  );

  scContent = scContent.replace(
    '<QrDownloadMenu url={directoryUrl} channelName="directorio-markix" />',
    `<div className="flex items-center gap-1.5 justify-center flex-wrap">
              <QrDownloadMenu url={directoryUrl} channelName="directorio-markix" />
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setPdfTarget({ url: directoryUrl, name: "Directorio Markix" })}
                className="h-7 text-[10px] font-black uppercase text-muted-foreground hover:text-primary gap-1 px-2"
              >
                <Download className="h-3 w-3" />
                <span>PDF QR</span>
              </Button>
            </div>`
  );

  scContent = scContent.replace(
    '<QrDownloadMenu url={cardUrl} channelName={card.ref} />',
    `<div className="flex items-center gap-1.5 justify-center flex-wrap">
                  <QrDownloadMenu url={cardUrl} channelName={card.ref} />
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setPdfTarget({ url: cardUrl, name: card.name || card.ref })}
                    className="h-7 text-[10px] font-black uppercase text-muted-foreground hover:text-primary gap-1 px-2"
                  >
                    <Download className="h-3 w-3" />
                    <span>PDF QR</span>
                  </Button>
                </div>`
  );

  scContent = scContent.replace(
    '</section>',
    `  <PdfQrModal
        isOpen={!!pdfTarget}
        onClose={() => setPdfTarget(null)}
        url={pdfTarget?.url || ''}
        cardName={pdfTarget?.name || ''}
      />
    </section>`
  );

  fs.writeFileSync(scPath, scContent, 'utf8');
  console.log('✓ ACTUALIZADO QUIRÚRGICAMENTE: ShareCardsSection.tsx');
} else {
  console.log('- ShareCardsSection.tsx ya estaba actualizado.');
}

// 2. PARCHAR pedidos-por-canal/page.tsx
const pagePath = path.join(process.cwd(), 'src/app/(dashboard)/dashboard/medicion/pedidos-por-canal/page.tsx');
let pageContent = fs.readFileSync(pagePath, 'utf8');

// Crear backup si no existe
fs.writeFileSync(`${pagePath}.bak`, pageContent, 'utf8');
console.log('✓ RESPALDO CREADO: pedidos-por-canal/page.tsx.bak');

if (!pageContent.includes('PdfQrModal')) {
  pageContent = pageContent.replace(
    'import { QrDownloadMenu } from "@/components/share-cards/QrDownloadMenu";',
    'import { QrDownloadMenu } from "@/components/share-cards/QrDownloadMenu";\nimport { PdfQrModal } from "@/components/share-cards/PdfQrModal";'
  );

  pageContent = pageContent.replace(
    'const { toast } = useToast();',
    'const { toast } = useToast();\n  const [pdfTarget, setPdfTarget] = useState<{ url: string; name: string } | null>(null);'
  );

  pageContent = pageContent.replace(
    '<QrDownloadMenu url={trackedUrl} channelName={chan.id} />',
    `<div className="flex items-center gap-1.5 justify-center flex-wrap">
                                <QrDownloadMenu url={trackedUrl} channelName={chan.id} />
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setPdfTarget({ url: trackedUrl, name: chan.label })}
                                    className="h-7 text-[10px] font-black uppercase text-muted-foreground hover:text-primary gap-1 px-2"
                                >
                                    <Download className="h-3 w-3" />
                                    <span>PDF QR</span>
                                </Button>
                            </div>`
  );

  pageContent = pageContent.replace(
    '</div>\n  );\n}',
    `  <PdfQrModal
        isOpen={!!pdfTarget}
        onClose={() => setPdfTarget(null)}
        url={pdfTarget?.url || ''}
        cardName={pdfTarget?.name || ''}
      />
    </div>
  );
}`
  );

  fs.writeFileSync(pagePath, pageContent, 'utf8');
  console.log('✓ ACTUALIZADO QUIRÚRGICAMENTE: pedidos-por-canal/page.tsx');
} else {
  console.log('- pedidos-por-canal/page.tsx ya estaba actualizado.');
}

console.log('\n====================================================');
console.log('               PARCHADO FINALIZADO                  ');
console.log('====================================================');
