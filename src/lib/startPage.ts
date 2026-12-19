/**
 * O workspace sempre abre na Visão geral (no computador e no celular). O celular costuma reabrir a última
 * página da aba (ex.: o Quadro geral); por isso, ao abrir do zero ou voltar depois de um tempo parado,
 * a página inicial volta a ser a Visão geral. Recarregar logo em seguida mantém a página atual.
 * Links diretos (cliente, briefing, convite, troca de senha) continuam abrindo onde apontam.
 */
const KEY = 'bow-last-active';
const IDLE_MS = 30 * 60 * 1000;
const KEEP = /^\/(b|p|propostas|assinar|contratos|mapa-mental|convite|redefinir-senha|recuperar-senha|criar-conta|login|clientes\/[^/]+|briefings\/[^/]+)(\/|$)/;

export function setupStartPage() {
  try {
    const entry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    const last = Number(localStorage.getItem(KEY)) || 0;
    const fresh = entry?.type === 'navigate' || Date.now() - last > IDLE_MS;
    const path = location.hash.replace(/^#/, '').split('?')[0] || '/';
    if (fresh && path !== '/' && !KEEP.test(path)) history.replaceState(history.state, '', `${location.pathname}${location.search}#/`);
    const mark = () => localStorage.setItem(KEY, String(Date.now()));
    mark();
    addEventListener('pagehide', mark);
    document.addEventListener('visibilitychange', mark);
  } catch { /* sem histórico ou armazenamento: segue na página pedida */ }
}
