import type { ReactNode } from 'react';
import logo from '@/assets/logos/logotipo-bow.svg';
import { BrandSymbol3D } from '@/components/BrandSymbol3D';

interface Props { title: string; description?: string; children: ReactNode; footer?: ReactNode; note?: ReactNode }

/**
 * Tela de acesso (Figma "B0W STUDIO", frame de login): fundo escuro com o símbolo 3D do hero do site e o slogan à esquerda
 * (a partir de 1024 px) e o cartão de vidro com o formulário à direita. Sempre no tema escuro, como no layout.
 */
export function AuthLayout({ title, description, children, footer, note }: Props) {
  return (
    <main data-theme="dark" className="auth-screen relative isolate grid min-h-dvh overflow-hidden lg:grid-cols-[minmax(0,1fr)_minmax(440px,572px)] lg:gap-8 lg:pr-[clamp(32px,13.6vw,262px)]">
      <div className="relative hidden min-h-dvh lg:block">
        <BrandSymbol3D className="absolute inset-0" />
        <p aria-hidden className="pointer-events-none relative pt-[max(48px,calc(50dvh-328px))] pl-[8.2vw] font-medium text-[clamp(40px,2.8vw,54px)] leading-none text-white/35">
          Mais Marca<br />Menos Ruído.
        </p>
      </div>

      <div className="grid content-center justify-items-center px-4 py-8 sm:px-6">
        <section aria-labelledby="auth-title" className="auth-card animate-rise grid gap-5">
          <header className="grid justify-items-center gap-3.5 pb-3 text-center">
            <img src={logo} alt="BØW Studio" width={222} height={77} className="h-auto w-[min(222px,60%)]" />
            <h1 id="auth-title" className="font-sans text-[clamp(28px,2.2vw,35px)] leading-[1.25] font-bold tracking-[-.05em] text-balance">{title}</h1>
            {description && <p className="text-[15px] text-[var(--muted)] text-pretty">{description}</p>}
          </header>
          {children}
          {footer && <div className="border-t border-white/12 pt-[18px] text-center text-[16px] font-light text-[#efefef]">{footer}</div>}
          {note && <p className="border-t border-white/12 pt-4 text-center text-[12px] font-medium text-[var(--subtle)] text-pretty">{note}</p>}
        </section>
      </div>
    </main>
  );
}
