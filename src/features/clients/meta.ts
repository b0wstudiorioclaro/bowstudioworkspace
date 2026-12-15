import { CircleCheck, CirclePause, CircleSlash, Repeat, Target } from 'lucide-react';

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
