/**
 * Tira o preloader do index.html quando a primeira tela está pronta: login conferido, página carregada,
 * dados da primeira busca na tela (sem esqueletos) e fontes prontas. Assim o recarregamento não mostra
 * barras de carregamento nem a troca de fonte. Tempo mínimo curto para o símbolo não só piscar;
 * tempo máximo para nunca prender a pessoa no carregamento.
 */
const MIN_MS = 700;
const MAX_MS = 6000;
const BUSY = '.skeleton, [role="status"][aria-label="Carregando"]';

export function watchPreloader() {
  const element = document.getElementById('preloader');
  if (!element) return;
  const root = document.getElementById('root');
  const started = performance.now();
  let fontsReady = false;
  void (document.fonts?.ready ?? Promise.resolve()).then(() => { fontsReady = true; });
  let stableFrames = 0;
  let finished = false;

  const finish = () => {
    if (finished) return;
    finished = true;
    element.classList.add('is-done');
    element.setAttribute('aria-hidden', 'true');
    window.setTimeout(() => element.remove(), 600);
  };

  const check = () => {
    if (finished) return;
    const elapsed = performance.now() - started;
    const ready = fontsReady && !!root?.querySelector('h1, h2') && !root.querySelector(BUSY);
    stableFrames = ready ? stableFrames + 1 : 0;
    // Alguns quadros seguidos prontos: evita sair entre duas trocas rápidas de tela.
    if ((stableFrames >= 6 && elapsed >= MIN_MS) || elapsed >= MAX_MS) finish();
    else requestAnimationFrame(check);
  };
  requestAnimationFrame(check);
}
