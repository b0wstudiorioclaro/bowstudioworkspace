// Perguntas dos briefings (portadas de legacy/app/briefing-forms.js).
import type { BriefingType } from '@/types';

export interface Question { id: string; label: string; kind: 'text' | 'textarea' | 'choice' | 'multi'; options?: string[]; required?: boolean; hint?: string }
export interface Section { title: string; intro: string; questions: Question[] }

const text = (id: string, label: string, extra: Partial<Question> = {}): Question => ({ id, label, kind: 'text', ...extra });
const area = (id: string, label: string, extra: Partial<Question> = {}): Question => ({ id, label, kind: 'textarea', ...extra });
const choice = (id: string, label: string, options: string[], extra: Partial<Question> = {}): Question => ({ id, label, kind: 'choice', options, ...extra });
const multi = (id: string, label: string, options: string[], extra: Partial<Question> = {}): Question => ({ id, label, kind: 'multi', options, ...extra });

export const BRIEFING_TYPES: Array<{ id: BriefingType; label: string; summary: string }> = [
  { id: 'landing', label: 'Landing page', summary: 'Objetivo, oferta, seções e integrações da página.' },
  { id: 'social', label: 'Social media', summary: 'Redes, tom de voz, pilares e formatos de conteúdo.' },
  { id: 'traffic', label: 'Tráfego pago', summary: 'Objetivo, verba, público e rastreamento das campanhas.' },
  { id: 'identity', label: 'Identidade visual', summary: 'Personalidade, estilo, cores e aplicações da marca.' }
];
export const ALL_TYPES = BRIEFING_TYPES.map(type => type.id);
export const LIMITS = { short: 300, long: 4000 };

export const SECTIONS: Record<'company' | BriefingType | 'closing', Section> = {
  company: { title: 'Sobre a empresa', intro: 'Conte um pouco sobre o negócio. Essas respostas valem para todos os serviços.', questions: [
    text('company', 'Nome da empresa ou marca', { required: true }),
    text('segment', 'Segmento de atuação', { hint: 'Ex.: clínica odontológica, arquitetura, restaurante.' }),
    area('about', 'O que a empresa faz e como começou', { required: true }),
    area('audience', 'Quem é o cliente ideal', { hint: 'Idade, região, perfil, o que procura e o que o faz decidir.' }),
    area('differentials', 'Diferenciais em relação à concorrência'),
    area('competitors', 'Principais concorrentes ou marcas de referência'),
    text('website', 'Site ou perfil principal atual'),
    text('contactName', 'Responsável pelas aprovações', { required: true }),
    text('contactWhatsapp', 'WhatsApp para contato')
  ] },
  landing: { title: 'Landing page', intro: 'Vamos entender o objetivo da página e o que ela precisa comunicar.', questions: [
    choice('goal', 'Principal objetivo da página', ['Captar contatos (leads)', 'Vender um produto ou serviço', 'Divulgar um evento ou lançamento', 'Apresentar a empresa', 'Outro'], { required: true }),
    area('offer', 'O que será oferecido na página', { required: true, hint: 'Produto, serviço, condição especial, bônus.' }),
    text('cta', 'Ação principal que o visitante deve tomar', { hint: 'Ex.: chamar no WhatsApp, preencher o formulário, comprar.' }),
    multi('sections', 'Seções que a página deve ter', ['Apresentação', 'Benefícios', 'Como funciona', 'Depoimentos', 'Portfólio ou galeria', 'Preços ou planos', 'Perguntas frequentes', 'Sobre nós', 'Contato e mapa']),
    area('proof', 'Provas e depoimentos disponíveis'),
    multi('integrations', 'Integrações necessárias', ['Botão de WhatsApp', 'Formulário de contato', 'Pixel da Meta', 'Google Analytics ou Tag Manager', 'Agenda on-line', 'Pagamento on-line', 'CRM ou e-mail marketing']),
    choice('domain', 'Domínio e hospedagem', ['Já tenho domínio e hospedagem', 'Tenho só o domínio', 'Ainda não tenho', 'Não sei']),
    choice('materials', 'Textos e imagens', ['Já tenho os textos e as imagens', 'Tenho parte do material', 'Preciso que o BØW Studio produza']),
    area('references', 'Sites ou páginas que você gosta'),
    text('deadline', 'Data desejada para publicação')
  ] },
  social: { title: 'Social media', intro: 'Essas respostas orientam o planejamento editorial e o tom dos conteúdos.', questions: [
    multi('networks', 'Redes sociais que vamos gerenciar', ['Instagram', 'Facebook', 'TikTok', 'LinkedIn', 'YouTube', 'Pinterest'], { required: true }),
    text('handles', 'Perfis atuais (@)'),
    choice('frequency', 'Frequência desejada de publicações', ['3 por semana', '4 a 5 por semana', 'Diária', 'Quero uma recomendação']),
    multi('formats', 'Formatos de conteúdo', ['Feed', 'Carrossel', 'Stories', 'Reels', 'Lives']),
    area('tone', 'Como a marca deve falar'),
    area('pillars', 'Assuntos que não podem faltar'),
    area('avoid', 'Assuntos, palavras ou estilos para evitar'),
    choice('assets', 'Fotos e vídeos da empresa', ['Temos material próprio frequente', 'Temos pouco material', 'Precisamos de produção', 'Usaremos banco de imagens']),
    area('dates', 'Datas importantes, campanhas ou sazonalidades'),
    area('references', 'Perfis de referência'),
    text('approval', 'Quem aprova os conteúdos e em quanto tempo')
  ] },
  traffic: { title: 'Tráfego pago', intro: 'Precisamos dessas informações para estruturar as campanhas e medir o resultado.', questions: [
    choice('goal', 'Objetivo principal das campanhas', ['Gerar leads', 'Vender on-line', 'Receber mensagens no WhatsApp', 'Levar pessoas à loja física', 'Aumentar o reconhecimento da marca'], { required: true }),
    multi('platforms', 'Plataformas', ['Meta (Instagram e Facebook)', 'Google Ads', 'YouTube', 'TikTok Ads', 'LinkedIn Ads'], { required: true }),
    text('budget', 'Verba mensal de mídia (R$)', { hint: 'Valor investido nas plataformas, separado dos honorários.' }),
    text('region', 'Região de atuação'),
    area('offer', 'Produto, serviço ou oferta a anunciar', { required: true }),
    text('ticket', 'Ticket médio por venda (R$)'),
    text('target', 'Meta de resultado', { hint: 'Ex.: 100 leads por mês, custo por lead até R$ 20.' }),
    choice('history', 'Já anunciou antes?', ['Sim, com bons resultados', 'Sim, sem bons resultados', 'Não, será a primeira vez']),
    area('historyNotes', 'O que funcionou ou não nas campanhas anteriores'),
    multi('tracking', 'O que já está instalado', ['Pixel da Meta', 'Google Tag Manager', 'Google Analytics', 'Conversões configuradas', 'Nada ainda', 'Não sei']),
    choice('access', 'Acesso às contas de anúncio', ['Já tenho Business Manager e conta de anúncios', 'Tenho só a página no Facebook', 'Preciso de ajuda para criar']),
    text('destination', 'Para onde o anúncio deve levar')
  ] },
  identity: { title: 'Identidade visual', intro: 'Queremos entender a personalidade da marca antes de desenhar.', questions: [
    text('brandName', 'Nome da marca como deve aparecer', { required: true }),
    choice('stage', 'Situação atual', ['Marca nova', 'Redesign de uma marca existente', 'Ajustes na marca atual']),
    area('story', 'História e propósito da marca'),
    area('values', 'Missão, visão e valores'),
    text('personality', 'Três palavras que descrevem a marca', { required: true }),
    multi('style', 'Estilo desejado', ['Minimalista', 'Moderno', 'Clássico', 'Sofisticado', 'Divertido', 'Artesanal', 'Tecnológico', 'Orgânico']),
    text('colors', 'Cores que gostaria de usar'),
    text('avoidColors', 'Cores ou elementos para evitar'),
    multi('applications', 'Onde a marca será aplicada', ['Redes sociais', 'Site', 'Cartão de visita', 'Papelaria', 'Embalagem', 'Fachada ou sinalização', 'Uniforme', 'Veículos']),
    area('currentLogo', 'O que mudar ou manter da marca atual'),
    area('references', 'Marcas de referência'),
    text('deadline', 'Prazo desejado')
  ] },
  closing: { title: 'Para finalizar', intro: '', questions: [
    area('extra', 'Algo mais que devemos saber?'),
    text('files', 'Link de uma pasta com materiais', { hint: 'Google Drive, Dropbox ou WeTransfer com logos, fotos e referências.' })
  ] }
};

export type SectionId = keyof typeof SECTIONS;
export type Answers = Partial<Record<SectionId, Record<string, string>>>;

export const sectionsFor = (types: BriefingType[]): SectionId[] => ['company', ...ALL_TYPES.filter(id => types.includes(id)), 'closing'];
export const typeLabel = (id: BriefingType) => BRIEFING_TYPES.find(type => type.id === id)?.label || id;
export const typesLabel = (types: BriefingType[]) => types.length === ALL_TYPES.length ? 'Completo' : ALL_TYPES.filter(id => types.includes(id)).map(typeLabel).join(' + ');

/** Mantém só respostas de perguntas existentes, com opções válidas e tamanho limitado. */
export function sanitize(types: BriefingType[], raw: Record<string, Record<string, string | string[]>>): Answers {
  const result: Answers = {};
  for (const sectionId of sectionsFor(types)) {
    const section: Record<string, string> = {};
    for (const question of SECTIONS[sectionId].questions) {
      const value = raw[sectionId]?.[question.id];
      if (question.kind === 'multi') { const picked = (Array.isArray(value) ? value : []).filter(option => question.options?.includes(option)); if (picked.length) section[question.id] = picked.join(' | '); }
      else if (question.kind === 'choice') { if (typeof value === 'string' && question.options?.includes(value)) section[question.id] = value; }
      else if (typeof value === 'string' && value.trim()) section[question.id] = value.trim().slice(0, question.kind === 'textarea' ? LIMITS.long : LIMITS.short);
    }
    if (Object.keys(section).length) result[sectionId] = section;
  }
  return result;
}

export const missing = (types: BriefingType[], answers: Answers) => sectionsFor(types).flatMap(sectionId =>
  SECTIONS[sectionId].questions.filter(question => question.required && !answers[sectionId]?.[question.id]).map(question => ({ section: sectionId, question: question.id, label: question.label })));

export const readable = (types: BriefingType[], answers: Answers) => sectionsFor(types).map(sectionId => ({
  id: sectionId, title: SECTIONS[sectionId].title,
  items: SECTIONS[sectionId].questions.map(question => ({ label: question.label, value: String(answers[sectionId]?.[question.id] || '').split(' | ').filter(Boolean).join(', ') }))
}));

export const asText = (types: BriefingType[], answers: Answers) => readable(types, answers)
  .map(section => [`## ${section.title}`, ...section.items.map(item => `${item.label}: ${item.value || '—'}`)].join('\n')).join('\n\n');
