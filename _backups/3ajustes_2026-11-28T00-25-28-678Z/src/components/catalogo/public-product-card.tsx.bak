'use client';

import { CountdownTimer } from "./countdown-timer";

import SocialProofBadge from './SocialProofBadge';
import type { SocialProofProductMetrics } from '@/models/social-proof';
import React from 'react';
import Image from 'next/image';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '../ui/card';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import { Star, Eye } from 'lucide-react';
import type { Product } from '../../models/product';
import { calcularPrecioCliente, type PricingContext } from '@/constants/pricingPlans';
import type { Promotion } from '../../models/promotion';
import { promotionService } from '../../services/promotion-service';
import { stripHtml } from '../../lib/utils';

interface PublicProductCardProps {
  product: Product;
  promotions: Promotion[];
  onView: () => void;
  onBuy: () => void;
  planContext?: PricingContext;
  socialProof?: SocialProofProductMetrics;
}

export default function PublicProductCard({ product, promotions = [], onView, onBuy, planContext, socialProof }: PublicProductCardProps) {
  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      minimumFractionDigits: 0,
    }).format(value);
  };

  const discountInfo = promotionService.calculateDiscountedPrice(product, promotions);

  return (
    <Card className="w-full min-w-0 flex flex-col self-start overflow-hidden hover:shadow-xl transition-all duration-300 border-gray-100 group relative">
      {/* Badge de Descuento sobre la imagen */}
      {discountInfo.hasDiscount && (
        <div className="absolute top-3 left-3 z-10 flex flex-col items-start gap-1.5 animate-in fade-in zoom-in duration-300">
          <Badge className="bg-red-600 hover:bg-red-700 text-white font-black border-none shadow-md px-3 py-1">
            {discountInfo.promotion?.type === 'percentage' 
              ? `-${discountInfo.promotion.discountValue}%` 
              : 'OFERTA'}
          </Badge>
          {discountInfo.promotion?.showCountdown && discountInfo.promotion?.validUntil && (
            <CountdownTimer targetDate={discountInfo.promotion.validUntil} variant="badge" />
          )}
        </div>
      )}

      {product.images?.[0] && (
        <div 
          className="relative aspect-square w-full cursor-pointer overflow-hidden bg-muted"
          onClick={onView}
        >
          <Image 
            src={product.images[0]} 
            alt={product.name} 
            fill 
            sizes="(max-width: 640px) 100vw, (max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="object-contain p-1 md:p-0 md:object-cover transition-transform duration-500 group-hover:scale-110"
          />
        </div>
      )}
      <CardContent className="p-4 flex-grow space-y-2 min-w-0">
        <div className="flex justify-between items-start gap-2 min-w-0">
            <CardTitle className="text-base font-bold line-clamp-2 min-h-[2.5rem] break-words min-w-0">{product.name}</CardTitle>
        </div>
        <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground min-w-0">
             <Star className="h-3 w-3 fill-yellow-400 text-yellow-400 shrink-0" />
             <span className="font-bold text-gray-700">{product.rating.toFixed(1)}</span>
             <span>({product.ratingCount})</span>
             <span className="mx-2">•</span>
             <span className="capitalize truncate max-w-full">{product.category}</span>
        </div>
        <p className="text-sm text-gray-500 line-clamp-2 break-words">
            {stripHtml(product.description || '')}
        </p>
        
        {/* Lógica de visualización de precios */}
        <div className="pt-2">
          {discountInfo.hasDiscount ? (
            <div className="flex flex-col">
              <span className="text-xs text-muted-foreground line-through decoration-red-400/50">
                {formatCurrency(discountInfo.originalPrice)}
              </span>
              <span className="text-2xl font-black text-red-600">
                {formatCurrency(discountInfo.finalPrice)}
              </span>
              {discountInfo.promotion?.showCountdown && discountInfo.promotion?.validUntil && (
                <CountdownTimer targetDate={discountInfo.promotion.validUntil} variant="compact" />
              )}
            </div>
          ) : (
            <div className="flex items-baseline flex-wrap">
              <p className="text-2xl font-black text-primary">
                  {formatCurrency(calcularPrecioCliente(product.basePrice ?? product.price, planContext))}
              </p>
              {planContext?.planType === 'hibrido' && (
                <span 
                  className="text-[10px] font-medium text-muted-foreground ml-2 bg-muted px-1.5 py-0.5 rounded cursor-help"
                  title="Incluye tarifa de servicio Markix"
                >
                  Servicio Markix incl.
                </span>
              )}
            </div>
          )}
        </div>
        <SocialProofBadge metrics={socialProof} />
      </CardContent>
      <CardFooter className="p-4 pt-0 gap-2">
        <Button variant="outline" size="sm" className="flex-1 min-h-[44px] sm:min-h-0" onClick={onView}>
            <Eye className="mr-2 h-4 w-4" /> Ver
        </Button>
        <Button size="sm" className="flex-1 font-bold min-h-[44px] sm:min-h-0" onClick={onBuy}>
            Comprar
        </Button>
      </CardFooter>
    </Card>
  );
}
