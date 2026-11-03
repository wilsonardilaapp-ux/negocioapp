const fs = require('fs');
const path = require('path');

console.log('====================================================');
console.log('       INICIO DE IMPLEMENTACIÓN: PDF QR             ');
console.log('====================================================');

// 1. CREAR EL COMPONENTE NUEVO: PdfQrModal.tsx
const modalPath = path.join(process.cwd(), 'src/components/share-cards/PdfQrModal.tsx');
const modalContent = `'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { FileDown, Printer, Loader2, Sparkles } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import QRCodeLib from 'qrcode';
import { jsPDF } from 'jspdf';

interface PdfQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  url: string;
  cardName: string;
}

const QR_SIZE_OPTIONS = [
  { value: '200', label: 'Pequeño: 200×200 px', px: 200, name: 'pequeno' },
  { value: '400', label: 'Mediano: 400×400 px', px: 400, name: 'mediano' },
  { value: '600', label: 'Grande: 600×600 px', px: 600, name: 'grande' },
  { value: '1000', label: 'Póster: 1000×1000 px', px: 1000, name: 'poster' },
];

const PAPER_OPTIONS = [
  { value: 'carta', label: 'Carta (215.9 × 279.4 mm)', width: 215.9, height: 279.4 },
  { value: 'oficio', label: 'Oficio (215.9 × 330.2 mm)', width: 215.9, height: 330.2 },
];

// Opciones de cantidad: de 5 en 5 desde 5 hasta 200
const QUANTITY_OPTIONS = Array.from({ length: 40 }, (_, i) => (i + 1) * 5);

export function PdfQrModal({ isOpen, onClose, url, cardName }: PdfQrModalProps) {
  const { toast } = useToast();

  const [qrSizeVal, setQrSizeVal] = useState('400');
  const [paperVal, setPaperVal] = useState('carta');
  const [quantity, setQuantity] = useState('5');
  const [title, setTitle] = useState('');
  const [footer, setFooter] = useState('');

  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedPdf, setGeneratedPdf] = useState<jsPDF | null>(null);
  const [generatedBlobUrl, setGeneratedBlobUrl] = useState<string | null>(null);

  // Limpiar PDF generado si cambian los parámetros
  useEffect(() => {
    setGeneratedPdf(null);
    if (generatedBlobUrl) {
      URL.revokeObjectURL(generatedBlobUrl);
      setGeneratedBlobUrl(null);
    }
  }, [qrSizeVal, paperVal, quantity, title, footer, url, isOpen]);

  const cleanSlug = (str: string) => {
    return str
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\\u0300-\\u036f]/g, '')
      .replace(/\\s+/g, '-')
      .replace(/[^a-z0-9-]/g, '');
  };

  const handleCreatePdf = async () => {
    if (!url) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'No hay URL válida para generar el código QR.',
      });
      return;
    }

    try {
      setIsGenerating(true);

      const chosenSize = QR_SIZE_OPTIONS.find((s) => s.value === qrSizeVal) || QR_SIZE_OPTIONS[1];
      const chosenPaper = PAPER_OPTIONS.find((p) => p.value === paperVal) || PAPER_OPTIONS[0];
      const totalCount = parseInt(quantity, 10) || 5;

      // 1. Generar la imagen QR en alta resolución exacta (ej: 1000px reales para Póster)
      const qrDataUrl = await QRCodeLib.toDataURL(url, {
        width: chosenSize.px,
        margin: 1,
        errorCorrectionLevel: 'M',
        color: { dark: '#000000', light: '#ffffff' },
      });

      // 2. Inicializar documento jsPDF
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: [chosenPaper.width, chosenPaper.height],
      });

      const margin = 10; // mm
      const printableW = chosenPaper.width - margin * 2;
      const printableH = chosenPaper.height - margin * 2;

      // Tamaño base en mm según 96 DPI: (px / 96) * 25.4
      let naturalQrMm = (chosenSize.px / 96) * 25.4;

      const titleReservedH = title.trim() ? 10 : 0;
      const footerReservedH = footer.trim() ? 10 : 0;
      const extraCellH = titleReservedH + footerReservedH + 4;

      const isPoster = chosenSize.px === 1000 || naturalQrMm > printableW;

      let cols = 1;
      let rows = 1;
      let qrWidthMm = naturalQrMm;
      let cellTotalW = qrWidthMm;
      let cellTotalH = qrWidthMm + extraCellH;
      let colGap = 8;
      let rowGap = 8;

      if (isPoster) {
        // Póster: 1 por página ajustado al área imprimible manteniendo 1:1
        qrWidthMm = Math.min(printableW, printableH - extraCellH);
        cellTotalW = qrWidthMm;
        cellTotalH = qrWidthMm + extraCellH;
        cols = 1;
        rows = 1;
      } else {
        // Cuadrícula automática que quepa con márgenes
        cols = Math.max(1, Math.floor((printableW + colGap) / (qrWidthMm + colGap)));
        rows = Math.max(1, Math.floor((printableH + rowGap) / (cellTotalH + rowGap)));
        if (cols * rows === 0) {
          cols = 1;
          rows = 1;
          qrWidthMm = Math.min(printableW, printableH - extraCellH);
          cellTotalW = qrWidthMm;
          cellTotalH = qrWidthMm + extraCellH;
        }
      }

      const itemsPerPage = cols * rows;

      // Centrado de la cuadrícula en la página
      const gridW = cols * cellTotalW + (cols - 1) * colGap;
      const gridH = rows * cellTotalH + (rows - 1) * rowGap;
      const startX = margin + Math.max(0, (printableW - gridW) / 2);
      const startY = margin + Math.max(0, (printableH - gridH) / 2);

      // Función auxiliar para dibujar texto centrado y sin desbordar el QR
      const drawBoundedText = (
        doc: jsPDF,
        text: string,
        centerX: number,
        y: number,
        maxW: number
      ) => {
        if (!text.trim()) return;
        let fontSize = isPoster ? 16 : qrWidthMm < 60 ? 8 : 10;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(fontSize);

        let lines = doc.splitTextToSize(text, maxW);
        while (lines.length > 2 && fontSize > 6) {
          fontSize -= 0.5;
          doc.setFontSize(fontSize);
          lines = doc.splitTextToSize(text, maxW);
        }

        const lineStep = fontSize * 0.42;
        lines.forEach((line: string, idx: number) => {
          const w = doc.getTextWidth(line);
          doc.text(line, centerX - w / 2, y + idx * lineStep);
        });
      };

      for (let i = 0; i < totalCount; i++) {
        if (i > 0 && i % itemsPerPage === 0) {
          pdf.addPage([chosenPaper.width, chosenPaper.height], 'portrait');
        }

        const slotIndex = i % itemsPerPage;
        const col = slotIndex % cols;
        const row = Math.floor(slotIndex / cols);

        const x = startX + col * (cellTotalW + colGap);
        const y = startY + row * (cellTotalH + rowGap);
        const centerX = x + qrWidthMm / 2;

        let currentY = y;

        // 1. Título arriba
        if (title.trim()) {
          drawBoundedText(pdf, title.trim(), centerX, currentY + 4, qrWidthMm);
          currentY += titleReservedH;
        }

        // 2. QR centrado
        pdf.addImage(qrDataUrl, 'PNG', x, currentY, qrWidthMm, qrWidthMm);
        currentY += qrWidthMm + 2;

        // 3. Pie abajo
        if (footer.trim()) {
          drawBoundedText(pdf, footer.trim(), centerX, currentY + 4, qrWidthMm);
        }
      }

      const blob = pdf.output('blob');
      const blobUrl = URL.createObjectURL(blob);

      setGeneratedPdf(pdf);
      setGeneratedBlobUrl(blobUrl);

      toast({
        title: 'PDF Generado Exitosamente',
        description: 'Ya puedes descargar o imprimir tu plantilla de códigos QR.',
      });
    } catch (err: any) {
      console.error('Error generando PDF de QR:', err);
      toast({
        variant: 'destructive',
        title: 'Error al crear PDF',
        description: err.message || 'Ocurrió un error inesperado al armar el PDF.',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownload = () => {
    if (!generatedPdf) return;
    const chosenSize = QR_SIZE_OPTIONS.find((s) => s.value === qrSizeVal) || QR_SIZE_OPTIONS[1];
    const safeName = cleanSlug(cardName) || 'canal';
    const filename = `qr-\${safeName}-\${chosenSize.name}.pdf`;
    generatedPdf.save(filename);
    toast({
      title: 'Descarga iniciada',
      description: `Archivo \${filename} guardado.`,
    });
  };

  const handlePrint = () => {
    if (!generatedBlobUrl) return;
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.src = generatedBlobUrl;
    document.body.appendChild(iframe);

    iframe.onload = () => {
      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      }, 250);
    };
  };

  const handleClose = () => {
    if (generatedBlobUrl) {
      URL.revokeObjectURL(generatedBlobUrl);
      setGeneratedBlobUrl(null);
    }
    setGeneratedPdf(null);
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent className="max-w-md w-full bg-white rounded-2xl p-6 shadow-2xl border border-gray-100 space-y-4">
        <DialogHeader className="space-y-1">
          <DialogTitle className="text-lg font-black tracking-tight text-gray-900 flex items-center gap-2">
            <FileDown className="h-5 w-5 text-primary" />
            Configurar PDF con Código QR
          </DialogTitle>
          <p className="text-xs text-muted-foreground font-medium">
            Genera una plantilla imprimible con cuadrícula para <span className="font-bold text-gray-800">{cardName}</span>.
          </p>
        </DialogHeader>

        <div className="space-y-3 py-1">
          {/* 1. TAMAÑO DEL QR */}
          <div className="space-y-1.5">
            <Label className="text-[11px] font-black uppercase tracking-wider text-gray-600">
              1. Tamaño del QR
            </Label>
            <Select value={qrSizeVal} onValueChange={setQrSizeVal}>
              <SelectTrigger className="h-10 text-xs font-semibold">
                <SelectValue placeholder="Selecciona un tamaño" />
              </SelectTrigger>
              <SelectContent>
                {QR_SIZE_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value} className="text-xs">
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* 2. TAMAÑO DE HOJA */}
          <div className="space-y-1.5">
            <Label className="text-[11px] font-black uppercase tracking-wider text-gray-600">
              2. Tamaño de Hoja
            </Label>
            <Select value={paperVal} onValueChange={setPaperVal}>
              <SelectTrigger className="h-10 text-xs font-semibold">
                <SelectValue placeholder="Selecciona tipo de papel" />
              </SelectTrigger>
              <SelectContent>
                {PAPER_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value} className="text-xs">
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* 3. CANTIDAD DE QR */}
          <div className="space-y-1.5">
            <Label className="text-[11px] font-black uppercase tracking-wider text-gray-600">
              3. Cantidad de QR
            </Label>
            <Select value={quantity} onValueChange={setQuantity}>
              <SelectTrigger className="h-10 text-xs font-semibold">
                <SelectValue placeholder="Cantidad total" />
              </SelectTrigger>
              <SelectContent className="max-h-52 overflow-y-auto">
                {QUANTITY_OPTIONS.map((qty) => (
                  <SelectItem key={qty} value={String(qty)} className="text-xs">
                    {qty} unidades
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* 4. TÍTULO DEL QR */}
          <div className="space-y-1.5">
            <Label className="text-[11px] font-black uppercase tracking-wider text-gray-600">
              4. Título del QR (Arriba)
            </Label>
            <Input
              placeholder="Ej: Ver el menú aquí ahora"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="h-10 text-xs font-bold"
              maxLength={60}
            />
          </div>

          {/* 5. PIE DE TEXTO */}
          <div className="space-y-1.5">
            <Label className="text-[11px] font-black uppercase tracking-wider text-gray-600">
              5. Pie de texto (Abajo)
            </Label>
            <Input
              placeholder="Ej: Escanea con tu cámara"
              value={footer}
              onChange={(e) => setFooter(e.target.value)}
              className="h-10 text-xs font-bold"
              maxLength={60}
            />
          </div>
        </div>

        {/* 6. BOTONES */}
        <DialogFooter className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-gray-100">
          <Button
            type="button"
            variant="outline"
            onClick={handleClose}
            className="w-full sm:w-auto h-9 text-xs font-bold"
          >
            Cancelar
          </Button>

          <Button
            type="button"
            onClick={handleCreatePdf}
            disabled={isGenerating}
            className="w-full sm:w-auto h-9 text-xs font-black gap-1.5 bg-primary text-white hover:bg-primary/90"
          >
            {isGenerating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            Crear PDF QR
          </Button>

          <Button
            type="button"
            onClick={handleDownload}
            disabled={!generatedPdf}
            variant="secondary"
            className="w-full sm:w-auto h-9 text-xs font-black gap-1.5"
          >
            <FileDown className="h-3.5 w-3.5" />
            Descargar PDF QR
          </Button>

          <Button
            type="button"
            onClick={handlePrint}
            disabled={!generatedPdf}
            variant="outline"
            className="w-full sm:w-auto h-9 text-xs font-black gap-1.5"
          >
            <Printer className="h-3.5 w-3.5" />
            Imprimir PDF QR
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
`;

fs.writeFileSync(modalPath, modalContent, 'utf8');
console.log('✓ CREADO: src/components/share-cards/PdfQrModal.tsx');


// 2. MODIFICAR ShareCardsSection.tsx (RESPALDO + CAMBIO ADITIVO)
const scPath = path.join(process.cwd(), 'src/components/share-cards/ShareCardsSection.tsx');
let scContent = fs.readFileSync(scPath, 'utf8');
fs.writeFileSync(`${scPath}.bak`, scContent, 'utf8');
console.log('✓ RESPALDO CREADO: ShareCardsSection.tsx.bak');

if (!scContent.includes('PdfQrModal')) {
  // Agregar import
  scContent = scContent.replace(
    'import { QrDownloadMenu } from "./QrDownloadMenu";',
    'import { QrDownloadMenu } from "./QrDownloadMenu";\nimport { PdfQrModal } from "./PdfQrModal";'
  );

  // Agregar estado
  scContent = scContent.replace(
    'const { toast } = useToast();',
    'const { toast } = useToast();\n  const [pdfTarget, setPdfTarget] = useState<{ url: string; name: string } | null>(null);'
  );

  // Reemplazar QrDownloadMenu del directorio fijo con fila de 2 botones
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

  // Reemplazar QrDownloadMenu de las tarjetas dinámicas con fila de 2 botones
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

  // Insertar componente PdfQrModal al final del render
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
  console.log('✓ ACTUALIZADO: src/components/share-cards/ShareCardsSection.tsx');
} else {
  console.log('- ShareCardsSection.tsx ya contenía la integración.');
}


// 3. MODIFICAR pedidos-por-canal/page.tsx (RESPALDO + CAMBIO ADITIVO)
const pagePath = path.join(process.cwd(), 'src/app/(dashboard)/dashboard/medicion/pedidos-por-canal/page.tsx');
let pageContent = fs.readFileSync(pagePath, 'utf8');
fs.writeFileSync(`${pagePath}.bak`, pageContent, 'utf8');
console.log('✓ RESPALDO CREADO: pedidos-por-canal/page.tsx.bak');

if (!pageContent.includes('PdfQrModal')) {
  // Agregar import
  pageContent = pageContent.replace(
    'import { QrDownloadMenu } from "@/components/share-cards/QrDownloadMenu";',
    'import { QrDownloadMenu } from "@/components/share-cards/QrDownloadMenu";\nimport { PdfQrModal } from "@/components/share-cards/PdfQrModal";'
  );

  // Agregar estado
  pageContent = pageContent.replace(
    'const { toast } = useToast();',
    'const { toast } = useToast();\n  const [pdfTarget, setPdfTarget] = useState<{ url: string; name: string } | null>(null);'
  );

  // Reemplazar QrDownloadMenu de las tarjetas fijas con fila de 2 botones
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

  // Insertar componente PdfQrModal justo antes del cierre del contenedor principal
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
  console.log('✓ ACTUALIZADO: pedidos-por-canal/page.tsx');
} else {
  console.log('- page.tsx ya contenía la integración.');
}

console.log('\n====================================================');
console.log('         IMPLEMENTACIÓN COMPLETADA CON ÉXITO        ');
console.log('====================================================');
