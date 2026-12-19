import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import { useParams } from 'react-router-dom';
import { CheckCircle2, Eraser, FileSignature, Link2Off } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Checkbox, TextField } from '@/components/ui/Field';
import { EmptyState, ErrorBanner, Skeleton } from '@/components/ui/Feedback';
import { Panel } from '@/components/ui/Layout';
import { friendlyError, supabase } from '@/lib/supabase';
import { validSigner } from '@/utils/domain';
import type { ContractText, Signature } from '@/types';
import { ContractDocument } from './ContractDocument';

function SignatureField({ change }: { change: (image: string | null) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const draw = (event: PointerEvent<HTMLCanvasElement>) => {
    const pad = event.currentTarget;
    const ctx = pad.getContext('2d');
    if (!ctx || !event.isPrimary) return;
    const box = pad.getBoundingClientRect();
    const x = (event.clientX - box.left) * pad.width / box.width;
    const y = (event.clientY - box.top) * pad.height / box.height;
    if (event.type === 'pointerdown') {
      pad.setPointerCapture(event.pointerId);
      ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, y);
    } else if (pad.hasPointerCapture(event.pointerId)) {
      ctx.lineTo(x, y); ctx.stroke();
    }
  };
  return <fieldset className="min-w-0">
    <legend className="mb-2 text-[13px] font-bold text-muted">Desenhar assinatura (opcional)</legend>
    <canvas ref={canvas} width={800} height={240} aria-label="Desenhe sua assinatura com o mouse ou o dedo"
      className="block w-full touch-none rounded-2xl bg-white" onPointerDown={draw} onPointerMove={draw}
      onLostPointerCapture={event => change(event.currentTarget.toDataURL())} />
    <Button variant="ghost" icon={<Eraser size={15} />} onClick={() => { canvas.current?.getContext('2d')?.clearRect(0, 0, 800, 240); change(null); }}>Limpar desenho</Button>
  </fieldset>;
}

function SignForm({ token, onSigned }: { token: string; onSigned: (signature: Signature) => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [drawing, setDrawing] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!validSigner(name, email, accepted)) return setError('Informe seu nome, e-mail e confirme o aceite.');
    setBusy(true); setError('');
    try {
      const result = await supabase.rpc('sign_contract', {
        share_token: token, full_name: name.trim(), email: email.trim(), drawing, accepted
      });
      if (result.error) throw result.error;
      onSigned({ signed_at: result.data, signer_name: name.trim(), signer_email: email.trim(), signature: drawing });
    } catch (reason) { setError(friendlyError(reason)); }
    finally { setBusy(false); }
  };
  return <Panel title="Assinar contrato">
    <form className="grid gap-4" onSubmit={submit}>
      <TextField label="Nome completo" autoComplete="name" required maxLength={160} value={name} onChange={e => setName(e.target.value)} />
      <TextField label="E-mail" type="email" autoComplete="email" required maxLength={254} value={email} onChange={e => setEmail(e.target.value)} />
      <SignatureField change={setDrawing} />
      <Checkbox required label="Li e aceito o contrato e seus anexos. Confirmo minha assinatura eletrônica com os dados acima." checked={accepted} onChange={e => setAccepted(e.target.checked)} />
      <p className="text-sm text-muted">O nome, o e-mail, o desenho e a data do aceite ficarão registrados nesta versão do contrato.</p>
      {error && <ErrorBanner message={error} />}
      <Button type="submit" variant="primary" icon={<FileSignature size={18} />} loading={busy}>Assinar contrato</Button>
    </form>
  </Panel>;
}

function PublicCopy({ token }: { token: string }) {
  const [doc, setDoc] = useState<ContractText | null>();
  const [signature, setSignature] = useState<Signature>();
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(token)) { setDoc(null); return; }
    void supabase.rpc('get_public_contract', { share_token: token }).then(result => {
      if (!active) return;
      if (result.error) setError(friendlyError(result.error));
      else setDoc(result.data);
    });
    return () => { active = false; };
  }, [token]);
  if (error) return <ErrorBanner message={error} onRetry={() => location.reload()} />;
  if (doc === undefined) return <Skeleton />;
  if (!doc) return <><h1 className="sr-only">Assinatura de contrato</h1><EmptyState icon={Link2Off} title="Link indisponível" text="O contrato já foi assinado ou o link perdeu a validade. Se precisar de uma cópia, fale com a equipe." /></>;
  return <>
    <header className="mb-6 grid gap-2">
      <h1 className="flex items-center gap-3">{signature && <CheckCircle2 className="text-[var(--green)]" />} {signature ? 'Contrato assinado' : 'Revisão e assinatura'}</h1>
      <p className="text-muted">{signature ? 'Baixe sua cópia e os anexos antes de sair. O link já foi encerrado.' : 'Confira o documento e os anexos antes de assinar.'}</p>
    </header>
    <ContractDocument doc={{ ...doc, ...signature }} />
    {!signature && <div className="mt-4"><SignForm token={token} onSigned={result => { setSignature(result); window.scrollTo(0, 0); }} /></div>}
  </>;
}

export default function SignContractPage() {
  const { token = '' } = useParams();
  return <main className="mx-auto max-w-3xl px-4 py-8 sm:py-12"><PublicCopy key={token} token={token} /></main>;
}
