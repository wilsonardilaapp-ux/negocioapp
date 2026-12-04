import { Timestamp } from 'firebase/firestore';
import { z } from 'zod';

/**
 * Identificador único y centralizado del módulo en la colección 'modules'.
 * Corresponde al ID real guardado en Firestore.
 * Verificado en Firebase Console: "chatbot-menu-publico"
 */
export const PUBLIC_MENU_CHATBOT_MODULE_ID = 'chatbot-menu-publico';

export interface PublicMenuChatbotConfig {
  assistantName: string;
  greetingMessage: string;
  primaryColor: string;
  secondaryColor: string;
  buttonColor: string;
  textColor: string;
  headerColor: string;
  avatarUrl: string | null;
  logoUrl: string | null;
  backgroundUrl: string | null;
  position: 'bottom-right' | 'bottom-left';
  autoOpenDelay: number; // en segundos
  isActive: boolean;
}

export interface PublicMenuAutoResponse {
  id: string;
  question: string;
  answer: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PublicMenuConversation {
  id: string;
  sessionId: string;
  startTime: Timestamp;
  status: 'active' | 'closed';
  messagesCount: number;
  satisfactionRating?: number;
}

export interface LocalMessage {
  role: 'user' | 'model';
  content: string;
  timestamp: Date;
  detectedProductId?: string; // ID del producto detectado en la conversación
  detectedCouponCode?: string; // Código de cupón detectado
  // Metadata para acciones interactivas
  suggestionData?: {
    originalProductId: string;
    suggestedProductId: string;
    reason: string;
    ruleId: string | null;
  };
  whatsappAction?: {
    url: string;
    label: string;
  };
}

export const DEFAULT_CHATBOT_CONFIG: PublicMenuChatbotConfig = {
  assistantName: 'Asistente Virtual',
  greetingMessage: '¡Hola! 👋 Bienvenido a nuestro menú. ¿En qué puedo ayudarte hoy?',
  primaryColor: '#4CAF50',
  secondaryColor: '#f8f9fa',
  buttonColor: '#4CAF50',
  textColor: '#000000',
  headerColor: '#4CAF50',
  avatarUrl: null,
  logoUrl: null,
  backgroundUrl: null,
  position: 'bottom-right',
  autoOpenDelay: 5,
  isActive: false,
};

// --- SCHEMAS PARA EL FLUJO DE IA ---

export const PublicMenuChatbotInputSchema = z.object({
  businessId: z.string().describe('ID único del negocio'),
  question: z.string().describe('Pregunta del cliente'),
  sessionId: z.string().describe('ID de sesión del visitante'),
  history: z.array(z.object({
    role: z.string(),
    content: z.string(),
  })).optional().describe('Historial reciente de la conversación'),
  channel: z.enum(['domicilio', 'mesa']).optional().describe('Canal actual del catálogo para calcular precio final'),
  cartItems: z.array(z.object({
    productId: z.string(),
    name: z.string(),
    quantity: z.number(),
    unitPrice: z.number(),
  })).optional().describe('Estado real actual del carrito en la UI'),
  enabledPaymentMethods: z.array(z.string()).optional().describe('Métodos de pago reales habilitados para el negocio'),
  appliedCouponCode: z.string().optional().describe('Código de cupón actualmente aplicado en el carrito'),
});

export type PublicMenuChatbotInput = z.infer<typeof PublicMenuChatbotInputSchema>;

export const PublicMenuChatbotOutputSchema = z.object({
  answer: z.string().describe('Respuesta generada'),
  source: z.enum(['custom_response', 'business_info', 'catalog', 'ai_generated', 'fallback']).describe('Fuente de la respuesta'),
  detectedProductId: z.string().optional().describe('ID del producto si el usuario expresa interés o intención de compra'),
  detectedCouponCode: z.string().optional().describe('Código de cupón si el usuario menciona uno o quiere aplicarlo'),
  suggestion: z.object({
    suggestedProductId: z.string(),
    suggestionType: z.enum(['cross-sell', 'upsell', 'bundle']),
    reason: z.string(),
    ruleId: z.string(),
  }).optional().describe('Sugerencia válida proveniente exclusivamente de una regla activa'),
  cartAction: z.object({
    type: z.enum(['add']),
    productId: z.string(),
    quantity: z.number(),
  }).optional().describe('Acción real solicitada para agregar producto al carrito'),
  orderAction: z.object({
    type: z.enum(['create_order']),
    customerName: z.string().optional(),
    customerPhone: z.string().optional(),
    tipoEntrega: z.enum(['domicilio', 'recoger_en_tienda']).optional(),
    customerAddress: z.string().optional(),
    paymentMethod: z.string().optional(),
    notes: z.string().optional(),
  }).optional().describe('Acción real solicitada para crear pedido'),
});

export type PublicMenuChatbotOutput = z.infer<typeof PublicMenuChatbotOutputSchema>;
