import type { ReactNode } from 'react';
import { Moon, Sun } from 'lucide-react';
import logo from '@/assets/logos/logotipo-bow.svg';
import symbol from '@/assets/login-symbol.png';
import { useTheme } from '@/contexts/ThemeContext';
import { AnimatedBackground } from '@/components/AnimatedBackground';
import { Button } from '@/components/ui/Button';

interface Props { title: string; description?: string; children: ReactNode; footer?: ReactNode; note?: ReactNode }

/**
 * Tela de acesso em duas colunas: a marca à esquerda (a partir de 1024 px) e o painel do formulário à direita.
 * No celular fica só o painel, com o logotipo no topo.
 */
export function AuthLayout({ title, description, children, footer, note }: Props) {
  const { resolved, setPreference } = useTheme();
  const logoClass = 'h-auto [[data-theme=light]_&]:invert';
  return (
    <main className="relative grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(440px,520px)]">
      <AnimatedBackground />

      <aside aria-hidden className="hidden min-h-dvh flex-col justify-between p-12 lg:flex xl:p-16">
        <img src={logo} alt="" width={150} height={52} className={`w-28 ${logoClass}`} />
        <div className="grid max-w-xl justify-items-start gap-8">
          <img src={symbol} alt="" width={420} height={420} className="w-[min(300px,24vw)] drop-shadow-2xl" />
          <div className="grid gap-4">
            <p className="font-display text-[clamp(40px,4.4vw,64px)] leading-[.95] font-semibold tracking-[-.03em] text-balance">Mais marca.<br />Menos ruído.</p>
            <p className="max-w-[42ch] text-[15px] text-[var(--muted)] text-pretty">Demandas, prazos, entregáveis e financeiro do estúdio em um só lugar.</p>
          </div>
        </div>
        <small className="text-[var(--subtle)]">© {new Date().getFullYear()} BØW Studio</small>
      </aside>

      <section aria-labelledby="auth-title" className="relative flex min-h-dvh flex-col border-[var(--outline)] bg-[var(--glass)] px-6 py-6 backdrop-blur-xl sm:px-12 lg:border-l">
        <div className="flex items-center justify-between">
          <img src={logo} alt="BØW Studio" width={150} height={52} className={`w-24 lg:invisible ${logoClass}`} />
          <Button variant="ghost" iconOnly label={resolved === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
            icon={resolved === 'dark' ? <Sun size={18} /> : <Moon size={18} />} onClick={() => setPreference(resolved === 'dark' ? 'light' : 'dark')} />
        </div>

        <div className="grid flex-1 content-center py-10">
          <div className="animate-rise mx-auto grid w-full max-w-[380px] gap-8">
            <header className="grid gap-2">
              <h1 id="auth-title" className="text-[clamp(28px,3vw,36px)] leading-tight text-balance">{title}</h1>
              {description && <p className="text-[15px] text-[var(--muted)] text-pretty">{description}</p>}
            </header>
            {children}
            {footer && <div className="border-t border-[var(--line)] pt-6 text-center text-[14px] text-[var(--muted)]">{footer}</div>}
          </div>
        </div>

        {note && <p className="text-center text-[12px] text-[var(--subtle)] text-pretty">{note}</p>}
      </section>
    </main>
  );
}
