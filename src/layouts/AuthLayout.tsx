import type { ReactNode } from 'react';
import { Moon, Sun } from 'lucide-react';
import logo from '@/assets/logos/logotipo-bow.svg';
import symbol from '@/assets/login-symbol.png';
import { useTheme } from '@/contexts/ThemeContext';
import { AnimatedBackground } from '@/components/AnimatedBackground';
import { Button } from '@/components/ui/Button';

/** Tela de acesso: símbolo da marca e cartão de vidro (glassmorphism). */
export function AuthLayout({ title, description, children, footer }: { title: string; description?: string; children: ReactNode; footer?: ReactNode }) {
  const { resolved, setPreference } = useTheme();
  return (
    <main className="relative grid min-h-dvh items-center gap-6 px-4 py-8 lg:grid-cols-[1fr_minmax(380px,460px)] lg:px-16">
      <AnimatedBackground />
      <Button variant="ghost" iconOnly className="absolute top-4 right-4" label={resolved === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
        icon={resolved === 'dark' ? <Sun size={18} /> : <Moon size={18} />} onClick={() => setPreference(resolved === 'dark' ? 'light' : 'dark')} />
      <section aria-hidden className="hidden flex-col items-center gap-6 lg:flex">
        <img src={symbol} alt="" width={420} height={420} className="w-[min(420px,32vw)] drop-shadow-2xl" />
        <p className="font-display text-[clamp(32px,4vw,56px)] font-semibold tracking-[-.03em]">Mais Marca. Menos Ruído</p>
      </section>
      <section className="glass animate-rise mx-auto grid w-full max-w-md gap-5 rounded-[28px] p-6 sm:p-8" aria-labelledby="auth-title">
        <header className="grid justify-items-center gap-3 text-center">
          <img src={logo} alt="BØW Studio" width={150} height={52} className="h-auto w-36 [[data-theme=light]_&]:invert" />
          <h1 id="auth-title" className="text-[clamp(24px,4vw,32px)]">{title}</h1>
          {description && <p className="text-[var(--muted)]">{description}</p>}
        </header>
        {children}
        {footer && <div className="grid justify-items-center gap-2 text-[13px]">{footer}</div>}
      </section>
    </main>
  );
}
