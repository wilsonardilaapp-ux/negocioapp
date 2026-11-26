/**
 * @fileOverview Definición del modelo de eventos de rastreo de ventas.
 */

export interface TrackingEvent {
  businessId: string;
  trackingId: string;
  /** Tipo de evento de rastreo (aditivo; documentos históricos sin este campo son ventas/pedidos). */
  eventType?: 'visit' | 'order' | 'pos';
  /**
   * Identifica el origen exacto del pedido o visita.
   * 'terminal_pos' se usa para ventas físicas procesadas por el cajero.
   */
  source: 'terminal_pos' | 'catalogo_web' | 'whatsapp_link' | 'instagram' | 'facebook' | 'google' | 'qr' | 'reservas' | 'landing' | 'blog' | 'directorio' | 'redes' | 'web' | (string & {});
  /**
   * Categorización de canal para informes de Origen de Pedidos.
   */
  channel: 'presencial' | 'online' | 'redes_sociales' | 'directo';
  invoiceId: string | null;
  orderId: string | null;
  consecutiveNumber?: string | null; // Añadido para trazabilidad en reportes
  sellerId: string | null;
  sellerName: string | null;
  customerId: string | null;
  customerName: string | null;
  customerWhatsapp: string | null;
  paymentMethod: string | null;
  total: number;
  createdAt: any; // Timestamp de Firestore
}
