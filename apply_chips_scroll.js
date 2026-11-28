const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// 1. Archivo nuevo aislado: src/components/catalogo/CategoryChipsBar.tsx
const compRel = 'src/components/catalogo/CategoryChipsBar.tsx';
const compAbs = path.join(process.cwd(), compRel);
const compContent = `'use client';

import React, { useRef, useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

interface CategoryChipsBarProps {
  categories: string[];
  selectedCategory: string;
  onSelectCategory: (category: string) => void;
}

export function CategoryChipsBar({
  categories,
  selectedCategory,
  onSelectCategory,
}: CategoryChipsBarProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const isDownRef = useRef(false);
  const hasDraggedRef = useRef(false);
  const startXRef = useRef(0);
  const startScrollLeftRef = useRef(0);

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const { scrollLeft, clientWidth, scrollWidth } = el;
    setCanScrollLeft(scrollLeft > 2);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 2);
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = scrollRef.current;
    if (!el) return;

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        updateScrollState();
      });
      ro.observe(el);
    }

    window.addEventListener('resize', updateScrollState);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', updateScrollState);
    };
  }, [categories, updateScrollState]);

  const scrollByAmount = (offset: number) => {
    scrollRef.current?.scrollBy({ left: offset, behavior: 'smooth' });
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = scrollRef.current;
    if (!el) return;
    isDownRef.current = true;
    hasDraggedRef.current = false;
    startXRef.current = e.pageX;
    startScrollLeftRef.current = el.scrollLeft;
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDownRef.current) return;
    const el = scrollRef.current;
    if (!el) return;
    const dx = e.pageX - startXRef.current;
    if (Math.abs(dx) > 5) {
      hasDraggedRef.current = true;
      el.scrollLeft = startScrollLeftRef.current - dx;
    }
  };

  const stopDragging = () => {
    if (!isDownRef.current) return;
    isDownRef.current = false;
    if (hasDraggedRef.current) {
      setTimeout(() => {
        hasDraggedRef.current = false;
      }, 0);
    }
  };

  return (
    <div className="relative pb-2 sm:pb-4">
      {canScrollLeft && (
        <div
          aria-hidden="true"
          className="hidden md:block pointer-events-none absolute inset-y-0 left-0 w-[40px] bg-gradient-to-r from-white to-transparent z-10"
        />
      )}

      {canScrollRight && (
        <div
          aria-hidden="true"
          className="hidden md:block pointer-events-none absolute inset-y-0 right-0 w-[40px] bg-gradient-to-l from-white to-transparent z-10"
        />
      )}

      {canScrollLeft && (
        <button
          type="button"
          aria-label="Categorías anteriores"
          onClick={() => scrollByAmount(-300)}
          className="hidden md:flex items-center justify-center absolute top-1/2 -translate-y-1/2 left-0 z-20 h-9 w-9 rounded-full bg-white shadow-md border border-gray-200 text-gray-700 hover:bg-gray-50 transition-opacity"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      )}

      {canScrollRight && (
        <button
          type="button"
          aria-label="Categorías siguientes"
          onClick={() => scrollByAmount(300)}
          className="hidden md:flex items-center justify-center absolute top-1/2 -translate-y-1/2 right-0 z-20 h-9 w-9 rounded-full bg-white shadow-md border border-gray-200 text-gray-700 hover:bg-gray-50 transition-opacity"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      )}

      <div
        ref={scrollRef}
        onScroll={updateScrollState}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={stopDragging}
        onMouseLeave={stopDragging}
        className="flex items-center gap-2.5 sm:gap-4 overflow-x-auto py-1 px-1 no-scrollbar md:cursor-grab md:active:cursor-grabbing md:select-none"
      >
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={(e) => {
              if (hasDraggedRef.current) {
                e.preventDefault();
                return;
              }
              onSelectCategory(cat);
            }}
            className={cn(
              'rounded-full px-4 sm:px-6 min-h-[44px] sm:min-h-0 sm:h-10 font-bold whitespace-nowrap transition-all flex-shrink-0 border',
              selectedCategory === cat
                ? 'bg-primary text-white border-primary shadow-md scale-105'
                : 'bg-white text-muted-foreground border-gray-200 hover:bg-gray-50'
            )}
          >
            {cat}
          </button>
        ))}
      </div>
    </div>
  );
}
`;
fs.writeFileSync(compAbs, compContent, 'utf8');
console.log(`✓ Creado: ${compRel}`);

// 2. Respaldo .bak y edición mínima de src/app/(public)/catalog/[businessId]/page.tsx
const pageRel = 'src/app/(public)/catalog/[businessId]/page.tsx';
const pageAbs = path.join(process.cwd(), pageRel);
const original = fs.readFileSync(pageAbs, 'utf8');

fs.writeFileSync(`${pageAbs}.bak`, original, 'utf8');
const ts = new Date().toISOString().replace(/[:.]/g, '-');
const archive = path.join(process.cwd(), '_backups', `chips_scroll_${ts}`, 'page.tsx.bak');
fs.mkdirSync(path.dirname(archive), { recursive: true });
fs.writeFileSync(archive, original, 'utf8');
console.log(`✓ Respaldo creado: ${pageRel}.bak`);

let updated = original;
const importTarget = `import PublicProductCard from '@/components/catalogo/public-product-card';`;
if (!updated.includes(importTarget)) throw new Error('Import anchor no encontrado');
updated = updated.replace(
  importTarget,
  `${importTarget}\nimport { CategoryChipsBar } from '@/components/catalogo/CategoryChipsBar';`
);

const chipsTarget = `                        {categoriesList.length > 2 && (
                            <div className="flex items-center gap-2.5 sm:gap-4 overflow-x-auto py-1 px-1 pb-2 sm:pb-4 no-scrollbar">
                                {categoriesList.map((cat) => (
                                    <button
                                        key={cat}
                                        onClick={() => setSelectedCategory(cat)}
                                        className={cn(
                                            "rounded-full px-4 sm:px-6 min-h-[44px] sm:min-h-0 sm:h-10 font-bold whitespace-nowrap transition-all shrink-0 border",
                                            selectedCategory === cat 
                                                ? "bg-primary text-white border-primary shadow-md scale-105" 
                                                : "bg-white text-muted-foreground border-gray-200 hover:bg-gray-50"
                                        )}
                                    >
                                        {cat}
                                    </button>
                                ))}
                            </div>
                        )}`;

if (!updated.includes(chipsTarget)) throw new Error('Chips anchor no encontrado');
updated = updated.replace(
  chipsTarget,
  `                        {categoriesList.length > 2 && (
                            <CategoryChipsBar
                                categories={categoriesList}
                                selectedCategory={selectedCategory}
                                onSelectCategory={setSelectedCategory}
                            />
                        )}`
);

fs.writeFileSync(pageAbs, updated, 'utf8');
console.log(`✓ Actualizado: ${pageRel}\n`);
console.log(execSync(`git diff "${pageRel}"`, { encoding: 'utf8' }));
