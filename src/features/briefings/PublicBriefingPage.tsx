import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { CheckCircle2, CircleAlert, Loader2 } from 'lucide-react';
import logo from '@/assets/logos/logotipo-bow.svg';
import { friendlyError, supabase } from '@/lib/supabase';
import { AnimatedBackground } from '@/components/AnimatedBackground';
import { Button } from '@/components/ui/Button';
import { cn, date } from '@/utils/format';
import type { BriefingType } from '@/types';
import { SECTIONS, missing, readable, sanitize, sectionsFor, typesLabel, type Question, type SectionId } from '@/features/briefings/forms';

interface PublicBriefing { title: string; client_name: string; types: BriefingType[]; message: string | null; expires_at: string | null; organization: string; state: 'open' | 'answered' | 'closed' | 'expired' }
type Raw = Record<string, Record<string, string | string[]>>;

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh px-4 pb-10">
      <AnimatedBackground />
      <header className="mx-auto flex max-w-3xl items-center justify-between py-6"><img src={logo} alt="BØW Studio" width={112} height={39} className="h-auto w-28 [[data-theme=light]_&]:invert" /><span className="text-[13px] text-[var(--muted)]">Mais Marca. Menos Ruído</span></header>
      <main className="mx-auto grid max-w-3xl gap-4">{children}</main>
    </div>
  );
}
const State = ({ title, text, ok }: { title: string; text: string; ok?: boolean }) => (
  <section className="glass animate-rise grid justify-items-center gap-3 rounded-[28px] p-10 text-center">
    {ok ? <CheckCircle2 size={40} className="text-[var(--green)]" aria-hidden /> : <CircleAlert size={40} className="text-[var(--amber)]" aria-hidden />}
    <h1 className="text-[clamp(24px,5vw,34px)]">{title}</h1><p className="max-w-md text-[var(--muted)]">{text}</p>
  </section>
);

/** Página pública do briefing: lê e grava pelas funções seguras do banco, sem acesso às tabelas. */
export default function PublicBriefingPage() {
  const { token = '' } = useParams();
  const draftKey = `bow-briefing:${token}`;
  const [briefing, setBriefing] = useState<PublicBriefing | null | undefined>(undefined);
  const [raw, setRaw] = useState<Raw>(() => { try { return JSON.parse(sessionStorage.getItem(draftKey) || '{}').raw || {}; } catch { return {}; } });
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [invalid, setInvalid] = useState<string[]>([]);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    supabase.rpc('get_public_briefing', { briefing_token: token }).then(({ data, error: failure }) => setBriefing(failure ? null : (data as PublicBriefing) || null));
  }, [token]);
  // Rascunho só nesta aba do navegador (não fica guardado depois de fechar).
  useEffect(() => {
    if (!Object.keys(raw).length) return;
    const timer = window.setTimeout(() => { sessionStorage.setItem(draftKey, JSON.stringify({ raw })); setSavedAt(Date.now()); }, 400);
    return () => window.clearTimeout(timer);
  }, [raw, draftKey]);

  const sections = useMemo<SectionId[]>(() => briefing ? sectionsFor(briefing.types) : [], [briefing]);
  if (briefing === undefined) return <Shell><section className="glass grid place-items-center rounded-[28px] p-16"><Loader2 className="animate-spin text-[var(--brand)]" aria-label="Carregando" /></section></Shell>;
  if (!briefing) return <Shell><State title="Link inválido" text="Confira se o endereço foi copiado por completo ou peça um novo link." /></Shell>;
  if (done) return <Shell><State ok title="Respostas enviadas" text={`Obrigado. A equipe do ${briefing.organization} já recebeu o briefing e entra em contato com os próximos passos.`} /></Shell>;
  if (briefing.state !== 'open') return <Shell><State title={briefing.state === 'answered' ? 'Briefing já respondido' : briefing.state === 'expired' ? 'O prazo terminou' : 'Briefing encerrado'} text={`Fale com a equipe do ${briefing.organization} se precisar complementar.`} /></Shell>;

  const review = step === sections.length;
  const set = (section: string, id: string, value: string | string[]) => { setRaw(current => ({ ...current, [section]: { ...current[section], [id]: value } })); setInvalid(list => list.filter(key => key !== `${section}.${id}`)); };
  const go = (next: number) => { setStep(next); setError(''); window.scrollTo({ top: 0, behavior: 'smooth' }); requestAnimationFrame(() => heading.current?.focus()); };
  const validate = () => {
    if (review) return true;
    const section = sections[step];
    const gaps = SECTIONS[section].questions.filter(question => question.required && !(Array.isArray(raw[section]?.[question.id]) ? raw[section]?.[question.id]?.length : String(raw[section]?.[question.id] || '').trim()));
    setInvalid(gaps.map(question => `${section}.${question.id}`));
    if (gaps.length) setError(gaps.length === 1 ? 'Preencha o campo obrigatório destacado.' : `Preencha os ${gaps.length} campos obrigatórios destacados.`);
    return !gaps.length;
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!validate()) return;
    if (!review) { go(step + 1); return; }
    const answers = sanitize(briefing.types, raw);
    const gaps = missing(briefing.types, answers);
    if (gaps.length) { go(sections.indexOf(gaps[0].section)); return; }
    if (!name.trim()) { setError('Informe seu nome.'); return; }
    setSending(true); setError('');
    const { error: failure } = await supabase.rpc('submit_briefing_response', { briefing_token: token, response_answers: answers, name: name.trim(), email: email.trim() || null });
    setSending(false);
    if (failure) { setError(friendlyError(failure)); return; }
    sessionStorage.removeItem(draftKey);
    setDone(true);
  };

  const field = (section: SectionId, question: Question) => {
    const key = `${section}.${question.id}`;
    const value = raw[section]?.[question.id];
    const label = <>{question.label}{question.required && <span className="text-[var(--accent)]" aria-hidden> *</span>}</>;
    if (question.kind === 'choice' || question.kind === 'multi') {
      const picked = Array.isArray(value) ? value : value ? [value] : [];
      return (
        <fieldset key={key} className="grid gap-2" aria-invalid={invalid.includes(key) || undefined} aria-required={question.required}>
          <legend className="mb-1 font-bold">{label}{question.kind === 'multi' && <span className="font-normal text-[var(--muted)]"> · pode marcar mais de uma</span>}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {question.options?.map(option => (
              <label key={option} className={cn('flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border bg-[var(--bg)] px-4 py-2', picked.includes(option) ? 'border-[var(--brand)]' : invalid.includes(key) ? 'border-[var(--red)]' : 'border-[var(--line)]')}>
                <input type={question.kind === 'choice' ? 'radio' : 'checkbox'} name={key} className="size-4 accent-[var(--brand)]" checked={picked.includes(option)}
                  onChange={event => set(section, question.id, question.kind === 'choice' ? option : event.target.checked ? [...picked, option] : picked.filter(item => item !== option))} />
                {option}
              </label>
            ))}
          </div>
        </fieldset>
      );
    }
    const props = { id: key, className: 'control', value: String(value || ''), 'aria-invalid': invalid.includes(key) || undefined, 'aria-required': question.required, maxLength: question.kind === 'textarea' ? 4000 : 300,
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(section, question.id, event.target.value) };
    return (
      <div key={key} className="grid gap-2">
        <label htmlFor={key} className="font-bold">{label}</label>
        {question.hint && <small className="text-[var(--muted)]">{question.hint}</small>}
        {question.kind === 'textarea' ? <textarea rows={4} {...props} /> : <input {...props} />}
      </div>
    );
  };

  return (
    <Shell>
      <section className="glass animate-rise grid gap-3 rounded-[28px] p-6 sm:p-9">
        <p className="text-[13px] font-bold tracking-[.08em] text-[var(--accent)] uppercase">Briefing · {typesLabel(briefing.types)}</p>
        <h1>Olá, {briefing.client_name}</h1>
        {briefing.message && <p className="whitespace-pre-line">{briefing.message}</p>}
        {briefing.expires_at && <p className="text-[var(--muted)]">Responda até {date(briefing.expires_at)}.</p>}
      </section>
      <form onSubmit={submit} noValidate className="glass grid gap-5 rounded-[28px] p-6 sm:p-9">
        <div className="grid gap-2">
          <div className="flex justify-between text-[13px] font-bold"><span>Etapa {step + 1} de {sections.length + 1}</span><span className="text-[var(--muted)]">{review ? 'Última etapa' : `A seguir: ${step + 1 < sections.length ? SECTIONS[sections[step + 1]].title : 'Revisão'}`}</span></div>
          <progress className="h-1.5 w-full accent-[var(--brand)]" max={sections.length + 1} value={step + 1} aria-label="Progresso do briefing" />
        </div>
        <h2 ref={heading} tabIndex={-1}>{review ? 'Revise e envie' : SECTIONS[sections[step]].title}</h2>
        {!review && SECTIONS[sections[step]].intro && <p className="text-[var(--muted)]">{SECTIONS[sections[step]].intro}</p>}
        {review ? (
          <div className="grid gap-4">
            <div className="grid gap-2"><label htmlFor="respondent" className="font-bold">Seu nome <span className="text-[var(--accent)]" aria-hidden>*</span></label><input id="respondent" className="control" autoComplete="name" value={name} onChange={event => setName(event.target.value)} /></div>
            <div className="grid gap-2"><label htmlFor="respondent-email" className="font-bold">Seu e-mail</label><input id="respondent-email" type="email" className="control" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} /></div>
            {readable(briefing.types, sanitize(briefing.types, raw)).map((section, index) => (
              <section key={section.id} className="grid gap-2 rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4">
                <div className="flex justify-between"><h3>{section.title}</h3><button type="button" className="font-bold text-[var(--accent)]" onClick={() => go(index)}>Editar</button></div>
                <dl className="grid gap-1">{section.items.filter(item => item.value).map(item => <div key={item.label}><dt className="text-[13px] text-[var(--muted)]">{item.label}</dt><dd className="whitespace-pre-line">{item.value}</dd></div>)}</dl>
              </section>
            ))}
          </div>
        ) : SECTIONS[sections[step]].questions.map(question => field(sections[step], question))}
        {error && <p role="alert" className="text-[var(--red)]">{error}</p>}
        <div className="flex items-center gap-3 border-t border-[var(--line)] pt-4">
          {step > 0 && <Button variant="ghost" onClick={() => go(step - 1)}>Voltar</Button>}
          <span className="text-[12px] text-[var(--muted)]" role="status">{savedAt ? 'Rascunho salvo nesta aba' : ''}</span>
          <Button variant="primary" type="submit" className="ml-auto" loading={sending}>{review ? 'Enviar respostas' : 'Continuar'}</Button>
        </div>
      </form>
    </Shell>
  );
}
