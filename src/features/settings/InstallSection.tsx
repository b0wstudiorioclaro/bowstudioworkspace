import { useEffect, useState } from 'react';
import { CheckCircle2, Laptop, MonitorDown } from 'lucide-react';
import { useToast } from '@/contexts/ToastContext';
import { Button } from '@/components/ui/Button';
import { canPrompt, isInstalled, onInstallChange, promptInstall } from '@/lib/install';

const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
const isSafari = /Safari\//.test(ua) && !/Chrome|Chromium|Edg\//.test(ua);
const isFirefox = /Firefox\//.test(ua);
const isEdge = /Edg\//.test(ua);

/** Instala o workspace no computador: janela própria, ícone na barra de tarefas ou no Dock, sempre atualizado. */
export function InstallSection() {
  const notify = useToast();
  const [, refresh] = useState(0);
  useEffect(() => onInstallChange(() => refresh(value => value + 1)), []);
  const installed = isInstalled();

  const install = async () => {
    if (await promptInstall()) notify('Aplicativo instalado. Ele abre pelo ícone do BØW Studio.');
  };

  return (
    <div className="grid max-w-2xl gap-5">
      <div className="flex items-start gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[color-mix(in_srgb,var(--brand)_14%,transparent)] text-[var(--accent)]"><Laptop size={22} aria-hidden /></span>
        <div className="grid gap-1">
          <h3 className="font-display text-[18px] font-medium">Workspace no computador</h3>
          <p className="text-[14px] text-[var(--muted)] text-pretty">Instale o BØW Studio como aplicativo: ele abre em janela própria, com ícone na barra de tarefas (Windows) ou no Dock (Mac), e sempre na versão mais recente. Os dados continuam os mesmos do site.</p>
        </div>
      </div>

      {installed ? (
        <p className="flex items-center gap-2 text-[14px] font-bold text-[var(--income)]"><CheckCircle2 size={18} aria-hidden />Você já está usando o aplicativo instalado.</p>
      ) : canPrompt() ? (
        <Button variant="primary" icon={<MonitorDown size={17} />} className="justify-self-start" onClick={() => void install()}>Instalar no computador</Button>
      ) : (
        <div className="grid gap-2 rounded-2xl border border-[var(--outline)] bg-[var(--surface-1)] p-4 text-[14px]">
          <strong>Como instalar neste navegador</strong>
          {isSafari ? (
            <p className="text-[var(--muted)]">No Safari do Mac, abra o menu <b className="text-[var(--ink)]">Arquivo</b> e escolha <b className="text-[var(--ink)]">Adicionar ao Dock</b>. No iPhone, toque em Compartilhar e depois em <b className="text-[var(--ink)]">Adicionar à Tela de Início</b>.</p>
          ) : isFirefox ? (
            <p className="text-[var(--muted)]">O Firefox não instala aplicativos da web. Abra o workspace no <b className="text-[var(--ink)]">Google Chrome</b> ou no <b className="text-[var(--ink)]">Microsoft Edge</b> e volte a esta tela.</p>
          ) : (
            <ol className="grid list-decimal gap-1 pl-5 text-[var(--muted)]">
              <li>Clique no ícone de instalar no fim da barra de endereço (um monitor com uma seta).</li>
              <li>Ou abra o menu <b className="text-[var(--ink)]">⋮</b> {isEdge ? <>e escolha <b className="text-[var(--ink)]">Aplicativos → Instalar este site como aplicativo</b></> : <>e escolha <b className="text-[var(--ink)]">Transmitir, salvar e compartilhar → Instalar página como app</b></>}.</li>
              <li>Confirme em <b className="text-[var(--ink)]">Instalar</b>.</li>
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
