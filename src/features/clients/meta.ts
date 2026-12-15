import { Brush, Camera, CircleCheck, CirclePause, CircleSlash, Globe, Image, LayoutTemplate, Lightbulb, Megaphone, Repeat, Sparkles, Target, type LucideIcon } from 'lucide-react';

/** Status da parceria: cor sempre com ícone e texto. */
export const CLIENT_STATUS = {
  ativo: { label: 'Ativo', tone: 'green', icon: CircleCheck },
  pausado: { label: 'Pausado', tone: 'orange', icon: CirclePause },
  encerrado: { label: 'Encerrado', tone: 'neutral', icon: CircleSlash }
} as const;

/** Tipo de cliente: recorrente (mensalidade) ou projeto pontual. */
export const CLIENT_TYPE = {
  servico: { label: 'Recorrente', icon: Repeat, tone: 'blue' },
  projeto: { label: 'Projeto pontual', icon: Target, tone: 'purple' }
} as const;

export const whatsapp = (phone: string) => `https://wa.me/${phone.replace(/\D/g, '').replace(/^(?!55)(\d{10,11})$/, '55$1')}`;
export const PAYMENT_METHODS = ['Pix', 'Transferência bancária', 'Boleto', 'Cartão de crédito', 'Outro'];
export const CONTRACT_STATUS_OPTIONS = [{ value: 'pendente', label: 'A enviar' }, { value: 'enviado', label: 'Enviado, aguardando assinatura' }, { value: 'assinado', label: 'Assinado' }, { value: 'encerrado', label: 'Encerrado' }];

/**
 * Categorias de serviço do cliente (ex.: Flash Pizzaria = recorrente com Social media + Tráfego pago).
 * Cada uma com cor e ícone próprios; serviços fora da lista aparecem em neutro.
 */
export const SERVICES: Array<{ label: string; tone: string; icon: LucideIcon }> = [
  { label: 'Social media', tone: 'pink', icon: Image },
  { label: 'Tráfego pago', tone: 'blue', icon: Megaphone },
  { label: 'Identidade visual', tone: 'purple', icon: Brush },
  { label: 'Landing page', tone: 'cyan', icon: LayoutTemplate },
  { label: 'Website', tone: 'green', icon: Globe },
  { label: 'Branding', tone: 'orange', icon: Sparkles },
  { label: 'Produção audiovisual', tone: 'amber', icon: Camera },
  { label: 'Consultoria', tone: 'neutral', icon: Lightbulb }
];
const norm = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
/** Serviço cadastrado → categoria padrão (aceita variações como "SM", "trafego", "social"). */
export function serviceMeta(name: string) {
  const value = norm(name);
  const alias: Record<string, string> = { sm: 'Social media', social: 'Social media', 'midias sociais': 'Social media', trafego: 'Tráfego pago', ads: 'Tráfego pago', lp: 'Landing page', site: 'Website', identidade: 'Identidade visual' };
  const label = alias[value] || name;
  return SERVICES.find(item => norm(item.label) === norm(label)) || { label: name, tone: 'neutral', icon: Target };
}

/** Categoria do projeto criado junto com um cliente de projeto, a partir do primeiro serviço contratado. */
export function projectCategory(service: string | undefined) {
  if (!service) return null;
  const label = serviceMeta(service).label;
  const map: Record<string, string> = { Website: 'Website institucional', 'Social media': 'Social media', 'Tráfego pago': 'Tráfego pago', 'Identidade visual': 'Identidade visual', 'Landing page': 'Landing page', Branding: 'Branding', 'Produção audiovisual': 'Produção audiovisual' };
  return map[label] || 'Outro';
}
