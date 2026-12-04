
'use client';

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import RichTextEditor from '@/components/editor/RichTextEditor';
import type { Product } from '@/models/product';
import { calcularPrecioCliente, obtenerTasaComisionHibrida, type PricingContext } from '@/constants/pricingPlans';
import { UploadCloud, X, Loader2, ChevronLeft, ChevronRight, Plus, Pencil, Trash2 } from 'lucide-react';
import Image from 'next/image';
import { uploadMedia } from '@/ai/flows/upload-media-flow';
import { useToast } from '@/hooks/use-toast';
import { useUser } from '@/firebase';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { ScrollArea, ScrollBar } from '../ui/scroll-area';

const productSchema = z.object({
    name: z.string().min(3, "El nombre es requerido."),
    price: z.preprocess(
        (val) => parseFloat(String(val)),
        z.number().min(0, "El precio debe ser positivo.")
    ),
    stock: z.preprocess(
        (val) => parseInt(String(val), 10),
        z.number().int().min(0, "El stock debe ser un número entero positivo.")
    ),
    category: z.string().min(1, "La categoría es requerida."),
    description: z.string().min(10, "La descripción es muy corta."),
    packagingCost: z.preprocess(
      (val) => val === '' || val === undefined || val === null
        ? 0
        : parseFloat(String(val)),
      z.number().min(0, "El valor debe ser positivo.").optional()
    ),
});

interface ProductFormProps {
    planContext?: PricingContext;
    product: Product | null;
    onSave: (data: Omit<Product, 'id' | 'businessId'>) => void;
    onCancel: () => void;
    imageLimit: number;
}

type MediaItem = {
    url: string;
    type: 'image' | 'video';
};

const isVideo = (url: string) => {
    if (!url) return false;
    const videoExtensions = ['.mp4', '.webm', '.ogg'];
    return videoExtensions.some(ext => url.toLowerCase().includes(ext));
};

const MediaPreview = ({ 
    item, 
    alt, 
    objectFit = 'cover',
    sizes = "10rem" 
}: { 
    item: MediaItem, 
    alt: string, 
    objectFit?: 'cover' | 'contain',
    sizes?: string
}) => {
    if (item.type === 'video') {
        return <video src={item.url} className="rounded-md object-cover w-full h-full" autoPlay loop muted />;
    }
    return (
        <Image 
            src={item.url} 
            alt={alt} 
            fill 
            sizes={sizes}
            unoptimized={true} // Para la vista de edición queremos ver el archivo original nítido
            className={cn('rounded-md', objectFit === 'contain' ? 'object-contain' : 'object-cover')} 
        />
    );
};


const Lightbox = ({
    isOpen,
    onOpenChange,
    items,
    startIndex = 0,
}: {
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
    items: MediaItem[];
    startIndex?: number;
}) => {
    const [currentIndex, setCurrentIndex] = useState(startIndex);

    useEffect(() => {
        if(isOpen) {
            setCurrentIndex(startIndex);
        }
    }, [isOpen, startIndex]);

    const goToNext = useCallback(() => {
        setCurrentIndex((prevIndex) => (prevIndex + 1) % items.length);
    }, [items.length]);

    const goToPrevious = useCallback(() => {
        setCurrentIndex((prevIndex) => (prevIndex - 1 + items.length) % items.length);
    }, [items.length]);
    
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (!isOpen) return;
            if (event.key === 'ArrowRight') goToNext();
            if (event.key === 'ArrowLeft') goToPrevious();
            if (event.key === 'Escape') onOpenChange(false);
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, goToNext, goToPrevious, onOpenChange]);

    if (!items || items.length === 0) return null;

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
          <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col p-4 sm:p-6 bg-background">
            <DialogHeader>
              <DialogTitle>Galería</DialogTitle>
              <DialogDescription>
                Imágenes y videos del producto.
              </DialogDescription>
            </DialogHeader>
            <div className="flex-1 relative flex items-center justify-center">
              {items[currentIndex] && (
                <div className="relative w-full h-full max-h-[70vh]">
                  <MediaPreview 
                    item={items[currentIndex]!} 
                    alt={`Imagen ${currentIndex + 1}`} 
                    objectFit="contain" 
                    sizes="100vw"
                  />
                </div>
              )}
              {items.length > 1 && (
                  <>
                      <Button
                          variant="ghost"
                          size="icon"
                          onClick={goToPrevious}
                          aria-label="Imagen anterior"
                          className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/50 text-white hover:bg-black/75 h-10 w-10 z-10"
                      >
                          <ChevronLeft className="h-6 w-6" />
                      </Button>
                       <Button
                          variant="ghost"
                          size="icon"
                          onClick={goToNext}
                          aria-label="Siguiente imagen"
                          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/50 text-white hover:bg-black/75 h-10 w-10 z-10"
                      >
                          <ChevronRight className="h-6 w-6" />
                      </Button>
                  </>
              )}
            </div>
          </DialogContent>
        </Dialog>
    );
};

export default function ProductForm({ product, onSave, onCancel, imageLimit, planContext }: ProductFormProps) {
    const { profile } = useUser();
    const isSuperAdmin = profile?.role === 'super_admin';

    const { register, handleSubmit, control, reset, watch, formState: { errors } } = useForm<z.infer<typeof productSchema>>({
        resolver: zodResolver(productSchema),
    });

    const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
    const [mainImage, setMainImage] = useState<MediaItem | null>(null);
    const [isUploading, setIsUploading] = useState<number | null>(null);
    const { toast } = useToast();
    const watchedPrice = watch("price");
    const liveClientPriceDom = calcularPrecioCliente(watchedPrice, planContext, 'domicilio');
    const liveClientPriceMesa = calcularPrecioCliente(watchedPrice, planContext, 'mesa');
    const isHybridPlan = planContext?.planType === 'hibrido';

    const [isLightboxOpen, setIsLightboxOpen] = useState(false);
    const [selectedLightboxIndex, setSelectedLightboxIndex] = useState(0);

    const isLimitReached = useMemo(() => mediaItems.filter(item => item).length >= imageLimit, [mediaItems, imageLimit]);

    useEffect(() => {
        if (product) {
            reset({
                name: product.name,
                price: product.price,
                stock: product.stock,
                category: product.category,
                description: product.description,
                packagingCost: product.packagingCost ?? 0,
            });
            const initialMedia = product.images.map(url => (url ? { url, type: isVideo(url) ? 'video' : 'image' } : null)).filter(Boolean) as MediaItem[];
            setMediaItems(initialMedia);
            setMainImage(initialMedia[0] || null);
        } else {
            reset({
                name: '',
                price: 0,
                stock: 0,
                category: '',
                description: '',
                packagingCost: 0,
            });
            setMediaItems([]);
            setMainImage(null);
        }
    }, [product, reset]);
    
    const onSubmit = (data: z.infer<typeof productSchema>) => {
        const productData: Omit<Product, 'id' | 'businessId'> = {
            ...data,
            images: mediaItems.filter(item => item).map(item => item!.url),
            rating: product?.rating || 0,
            ratingCount: product?.ratingCount || 0,
            packagingCost: data.packagingCost ?? 0,
            imageSize: 800, // Hardcoded, as per original logic
        };
        onSave(productData);
    };

    const handleMediaUpload = async (file: File, index: number) => {
        if (mediaItems.filter(Boolean).length >= imageLimit) {
            toast({
                variant: 'destructive',
                title: 'Límite de imágenes alcanzado',
                description: `No puedes subir más de ${imageLimit} imágenes.`,
            });
            return;
        }

        setIsUploading(index);
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onloadend = async () => {
            const mediaDataUri = reader.result as string;
            try {
                const result = await uploadMedia({ mediaDataUri });
                
                const newMediaItem: MediaItem = { 
                    url: result.secure_url, 
                    type: file.type.startsWith('image') ? 'image' : 'video'
                };
                const newMediaItems = [...mediaItems];

                if (index >= newMediaItems.length) {
                    newMediaItems.push(newMediaItem);
                } else {
                    newMediaItems[index] = newMediaItem;
                }

                setMediaItems(newMediaItems);
                if (!mainImage) {
                    setMainImage(newMediaItem);
                }

                toast({ title: "Archivo subido", description: "El medio ha sido cargado a Cloudinary." });
            } catch (error: unknown) {
                 const message = error instanceof Error ? error.message : 'Error desconocido';
                toast({ variant: 'destructive', title: "Error al subir", description: message });
            } finally {
                setIsUploading(null);
            }
        };
    };
    
    const removeMedia = (indexToRemove: number) => {
        const removedItem = mediaItems[indexToRemove];
        const newMediaItems = mediaItems.filter((_, i) => i !== indexToRemove);
        setMediaItems(newMediaItems);

        if (mainImage?.url === removedItem?.url) {
            setMainImage(newMediaItems[0] || null);
        }
    };

    return (
        <>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 max-h-[85vh] overflow-y-auto p-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                
                {/* --- LEFT COLUMN --- */}
                <div className="space-y-4">
                    <Label>Imágenes/Videos del Producto (hasta {imageLimit})</Label>

                    {/* Main Image */}
                    <div className="relative w-full aspect-[4/3] border-2 border-dashed rounded-md flex items-center justify-center p-2 bg-muted/30">
                        {mainImage ? (
                            <div className="group relative w-full h-full">
                                <MediaPreview 
                                    item={mainImage} 
                                    alt="Producto Principal" 
                                    objectFit="contain" 
                                    sizes="(max-width: 768px) 100vw, 600px" // Mejor resolución para el preview
                                />
                            </div>
                        ) : (
                            <label className={cn("flex flex-col items-center justify-center w-full h-full cursor-pointer hover:bg-muted", isLimitReached && "cursor-not-allowed opacity-50")}>
                                <UploadCloud className="h-8 w-8 text-muted-foreground" />
                                <span className="text-sm text-center font-semibold text-muted-foreground mt-2">Imagen/Video Principal</span>
                                <Input 
                                    type="file" 
                                    className="hidden" 
                                    onChange={(e) => e.target.files && handleMediaUpload(e.target.files[0], 0)} 
                                    accept="image/*,video/*"
                                    disabled={isLimitReached}
                                />
                            </label>
                        )}
                    </div>

                    {/* Horizontal Thumbnails */}
                     <ScrollArea className="w-full">
                        <div className="flex w-max space-x-2 pb-2">
                             {Array.from({ length: imageLimit }).map((_, i) => {
                                const currentItem = mediaItems[i];
                                return (
                                    <div key={currentItem?.url || `placeholder-${i}`} className="relative aspect-square w-20 h-20 shrink-0">
                                        {isUploading === i ? (
                                            <div className="flex items-center justify-center w-full h-full border-2 border-dashed rounded-md bg-muted"><Loader2 className="h-6 w-6 animate-spin" /></div>
                                        ) : currentItem ? (
                                            <div className="group relative w-full h-full">
                                                <button 
                                                    type="button" 
                                                    onClick={() => setMainImage(currentItem)} 
                                                    className={cn(
                                                        "w-full h-full rounded-md ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring", 
                                                        mainImage?.url === currentItem.url && "ring-2 ring-primary"
                                                    )}
                                                >
                                                    <MediaPreview item={currentItem} alt={`Producto ${i + 1}`} sizes="80px" />
                                                </button>
                                                <Button type="button" variant="destructive" size="icon" className="absolute -top-1 -right-1 h-5 w-5 opacity-0 group-hover:opacity-100 rounded-full" onClick={() => removeMedia(i)}><X className="h-3 w-3" /></Button>
                                            </div>
                                        ) : !isLimitReached ? (
                                            <label className="flex flex-col items-center justify-center w-full h-full border-2 border-dashed rounded-md cursor-pointer hover:bg-muted p-1">
                                                <Plus className="h-5 w-5 text-muted-foreground" />
                                                <Input type="file" className="hidden" onChange={(e) => e.target.files && handleMediaUpload(e.target.files[0], i)} accept="image/*,video/*" />
                                            </label>
                                        ) : (
                                            <div className="flex items-center justify-center w-full h-full border-2 border-dashed rounded-md bg-muted/30" />
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                        <ScrollBar orientation="horizontal" />
                    </ScrollArea>
                </div>
                
                {/* --- RIGHT COLUMN --- */}
                <div className="space-y-4">
                     <div>
                        <Label htmlFor="name">Nombre del Producto</Label>
                        <Input id="name" {...register("name")} placeholder="Ej: Café Orgánico de Altura" />
                        {errors.name && <p className="text-sm text-destructive mt-1">{errors.name.message}</p>}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                        <div>
                            <Label htmlFor="price">Precio base (lo que tú recibes)</Label>
                            <Input id="price" type="number" step="0.01" {...register("price")} />
                            {errors.price && <p className="text-sm text-destructive mt-1">{errors.price.message}</p>}
                        </div>
                        {isSuperAdmin && (
                          isHybridPlan ? (
                            <>
                              <div>
                                <Label htmlFor="clientPriceDom">Precio Cliente (Domicilio)</Label>
                                <Input 
                                  id="clientPriceDom" 
                                  type="text" 
                                  readOnly 
                                  disabled 
                                  value={liveClientPriceDom > 0 ? new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(liveClientPriceDom) : '$ 0'} 
                                  className="bg-muted font-bold text-primary" 
                                />
                                <p className="text-[10px] text-muted-foreground mt-1">
                                  Tarifa de servicio en domicilio.
                                </p>
                              </div>
                              <div>
                                <Label htmlFor="clientPriceMesa">Precio Cliente (Mesa QR)</Label>
                                <Input 
                                  id="clientPriceMesa" 
                                  type="text" 
                                  readOnly 
                                  disabled 
                                  value={liveClientPriceMesa > 0 ? new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(liveClientPriceMesa) : '$ 0'} 
                                  className="bg-muted font-bold text-primary" 
                                />
                                <p className="text-[10px] text-muted-foreground mt-1">
                                  Tarifa de servicio en mesa.
                                </p>
                              </div>
                            </>
                          ) : (
                            <div>
                              <Label htmlFor="clientPrice">Precio final al cliente</Label>
                              <Input 
                                id="clientPrice" 
                                type="text" 
                                readOnly 
                                disabled 
                                value={liveClientPriceDom > 0 ? new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(liveClientPriceDom) : '$ 0'} 
                                className="bg-muted font-bold text-primary" 
                              />
                              <p className="text-[10px] text-muted-foreground mt-1">
                                Tu plan incluye el servicio por mensualidad. Sin comisiones.
                              </p>
                            </div>
                          )
                        )}
                        <div>
                            <Label htmlFor="stock">Stock</Label>
                            <Input id="stock" type="number" {...register("stock")} />
                            {errors.stock && <p className="text-sm text-destructive mt-1">{errors.stock.message}</p>}
                        </div>
                      <div>
                        <Label htmlFor="packagingCost">Costo de empaque</Label>
                        <Input
                          id="packagingCost"
                          type="number"
                          step="0.01"
                          placeholder="0 = sin empaque"
                          {...register("packagingCost")}
                        />
                        {errors.packagingCost && (
                          <p className="text-sm text-destructive">{errors.packagingCost.message}</p>
                        )}
                      </div>
                    </div>
                     <div>
                        <Label htmlFor="category">Categoría</Label>
                        <Input id="category" {...register("category")} placeholder="Ej: Bebidas Calientes" />
                        {errors.category && <p className="text-sm text-destructive mt-1">{errors.category.message}</p>}
                    </div>
                    <div>
                        <Label>Descripción (Contenido Adicional)</Label>
                        <Controller
                            name="description"
                            control={control}
                            render={({ field }) => (
                                <RichTextEditor value={field.value} onChange={field.onChange} />
                            )}
                        />
                        {errors.description && <p className="text-sm text-destructive mt-1">{errors.description.message}</p>}
                    </div>
                </div>
            </div>

            <div className="flex justify-end gap-2 pt-4 border-t">
                <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>
                <Button type="submit">Guardar Producto</Button>
            </div>
        </form>
        <Lightbox 
            isOpen={isLightboxOpen} 
            onOpenChange={setIsLightboxOpen}
            items={mediaItems}
            startIndex={selectedLightboxIndex}
        />
        </>
    );
}
