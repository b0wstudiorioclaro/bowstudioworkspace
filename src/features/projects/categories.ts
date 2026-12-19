/** Categorias padrão de projeto (as tags de Projetos criadas em Configurações entram junto). */
export const PROJECT_CATEGORIES = ['Identidade visual', 'Branding', 'Landing page', 'Website institucional', 'Social media', 'Tráfego pago', 'Produção audiovisual', 'Outro'];

const norm = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** O filtro agrupa variações de escrita sem alterar as categorias salvas. */
export const projectTypeKey = (category?: string | null) => norm(category || '').trim().replace(/\s+/g, ' ') || 'sem categoria';

export function projectTypeOptions(categories: Array<string | null | undefined>) {
  const types = new Map<string, string>();
  for (const category of categories) {
    const value = projectTypeKey(category);
    if (category?.trim() && !types.has(value)) types.set(value, category.trim());
  }
  types.set(projectTypeKey(null), 'Sem categoria');
  return Array.from(types, ([value, label]) => ({ value, label }));
}

/** Palavras que indicam cada categoria: servem para nomes livres da versão anterior e para nomes de projeto. */
const KEYWORDS: Array<[string, RegExp]> = [
  ['Landing page', /\b(landing|lp|pagina de (captura|vendas))\b/],
  ['Website institucional', /\b(site|website|institucional|wordpress|e-?commerce|loja virtual)\b/],
  ['Identidade visual', /\b(identidade|logo|logotipo|logomarca|marca visual|id visual)\b/],
  ['Branding', /\b(branding|naming|posicionamento|rebranding)\b/],
  ['Social media', /\b(social|sm|instagram|feed|posts?|conteudos?|reels|stories|midias sociais|redes sociais)\b/],
  ['Tráfego pago', /\b(trafego|ads|anuncios?|meta ads|google ads|campanhas?|gestao de trafego)\b/],
  ['Produção audiovisual', /\b(video|videos|audiovisual|filmagem|fotografia|fotos?|edicao|motion)\b/]
];

/** Categoria padrão para um texto livre, ou null se nada indicar. */
export function inferProjectCategory(text: string | null | undefined): string | null {
  if (!text) return null;
  const value = norm(text);
  const exact = PROJECT_CATEGORIES.find(item => norm(item) === value.trim());
  if (exact) return exact;
  return KEYWORDS.find(([, pattern]) => pattern.test(value))?.[0] ?? null;
}

/** Categoria de projeto → serviço do cliente (para completar clientes sem serviço cadastrado). */
export const SERVICE_OF_CATEGORY: Record<string, string> = {
  'Identidade visual': 'Identidade visual', Branding: 'Branding', 'Landing page': 'Landing page', 'Website institucional': 'Website',
  'Social media': 'Social media', 'Tráfego pago': 'Tráfego pago', 'Produção audiovisual': 'Produção audiovisual'
};

/** Categoria de demanda → serviço do cliente. */
export const SERVICE_OF_TASK: Record<string, string> = {
  'Social Media': 'Social media', 'Tráfego Pago': 'Tráfego pago', 'Identidade Visual': 'Identidade visual', Website: 'Website', 'Landing Page': 'Landing page', 'Edição de vídeo': 'Produção audiovisual'
};

/** Cor da categoria padrão: a mesma do serviço correspondente (SERVICES em clients/meta.ts). */
const TONES: Record<string, string> = { 'Identidade visual': 'purple', Branding: 'orange', 'Landing page': 'cyan', 'Website institucional': 'green', 'Social media': 'pink', 'Tráfego pago': 'blue', 'Produção audiovisual': 'amber' };
export function categoryTone(category: string): string | null {
  return TONES[category] || null;
}
