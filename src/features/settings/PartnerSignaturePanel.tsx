import { useState, type FormEvent } from 'react';
import { BadgeCheck, PenLine, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/Confirm';
import { ErrorBanner, Skeleton } from '@/components/ui/Feedback';
import { Checkbox, TextField } from '@/components/ui/Field';
import { Panel } from '@/components/ui/Layout';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useToast } from '@/contexts/ToastContext';
import { SignaturePad } from '@/features/contracts/SignaturePad';
import { usePartners } from '@/features/contracts/usePartners';
import { emitChange } from '@/hooks/useRecords';
import { friendlyError, supabase } from '@/lib/supabase';
import { dateTime } from '@/utils/format';
import type { PartnerSignature } from '@/types';

function SignatureForm({ saved, fallback }: { saved?: PartnerSignature; fallback: string }) {
  const { orgId } = useCurrentOrg();
  const notify = useToast();
  const confirm = useConfirm();
  const [name, setName] = useState(saved?.legal_name ?? fallback);
  const [taxId, setTaxId] = useState(saved?.tax_id ?? '');
  const [drawing, setDrawing] = useState<string | null>(null);
  const [editing, setEditing] = useState(!saved?.signature);
  const [authorized, setAuthorized] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const store = async (signature: string | null, accepted: boolean, done: string) => {
    setBusy(true); setError('');
    const { error: failure } = await supabase.rpc('save_partner_signature', { org: orgId, legal_name: name.trim(), tax_id: taxId.trim(), drawing: signature, authorized: accepted });
    setBusy(false);
    if (failure) { setError(friendlyError(failure)); return; }
    notify(done); emitChange('partner_signatures');
    setDrawing(null); setAuthorized(false); setEditing(!signature);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim().length < 3) return setError('Informe seu nome completo.');
    if (drawing && !authorized) return setError('Marque a autorização para usar a assinatura nos contratos.');
    // Sem desenho novo, a assinatura já autorizada continua a mesma.
    void store(drawing ?? saved?.signature ?? null, true, drawing ? 'Assinatura salva' : 'Dados salvos');
  };
  const remove = async () => {
    if (await confirm({ title: 'Remover assinatura?', message: 'Os próximos contratos sairão sem a sua assinatura. Os contratos já enviados não mudam.', confirm: 'Remover' })) void store(null, false, 'Assinatura removida');
  };
  return <form onSubmit={submit} className="grid gap-4 lg:grid-cols-2">
    <div className="grid content-start gap-3">
      <TextField label="Nome no contrato" required maxLength={160} value={name} onChange={event => setName(event.target.value)} />
      <TextField label="Seu CNPJ" maxLength={40} inputMode="numeric" placeholder="00.000.000/0001-00" value={taxId} onChange={event => setTaxId(event.target.value)} hint="Aparece na identificação dos contratados." />
    </div>
    <div className="grid content-start gap-3">
      {editing || !saved?.signature ? <>
        <SignaturePad legend="Desenhe sua assinatura" change={setDrawing} upload />
        {drawing && <Checkbox label="Autorizo aplicar esta assinatura aos contratos do estúdio." hint="Ela entra em todo contrato enviado por quem pode editar o Financeiro." checked={authorized} onChange={event => { setAuthorized(event.target.checked); setError(''); }} />}
      </> : <>
        <p className="flex items-center gap-2 font-bold text-[var(--green)]"><BadgeCheck size={18} />Assinatura pronta</p>
        <img src={saved.signature} alt="Sua assinatura salva" className="w-full max-w-sm rounded-2xl bg-white" />
        <small className="text-muted">Autorizada em {dateTime(saved.authorized_at)}</small>
        <div className="flex flex-wrap gap-2">
          <Button icon={<PenLine size={15} />} onClick={() => setEditing(true)}>Trocar assinatura</Button>
          <Button variant="ghost" icon={<Trash2 size={15} />} onClick={() => void remove()}>Remover</Button>
        </div>
      </>}
    </div>
    <div className="flex flex-wrap items-center gap-3 lg:col-span-2">
      <Button variant="primary" type="submit" loading={busy}>{drawing ? 'Salvar assinatura' : 'Salvar dados'}</Button>
      {editing && saved?.signature && <Button onClick={() => { setEditing(false); setDrawing(null); }}>Manter a atual</Button>}
      {error && <p role="alert" className="text-[var(--red)]">{error}</p>}
    </div>
  </form>;
}

/** Só para sócios: nome, CNPJ e assinatura que entram sozinhos nos contratos enviados. */
export function PartnerSignaturePanel({ fallback }: { fallback: string }) {
  const { loading, error, mine } = usePartners();
  return <div id="assinatura"><Panel title="Assinatura nos contratos" className="mt-4">
    <p className="mb-4 text-muted">Deixe sua assinatura pronta uma vez. Ela entra sozinha nos contratos que o estúdio enviar daqui em diante.</p>
    {error ? <ErrorBanner message={error} /> : loading ? <Skeleton /> : <SignatureForm key={mine?.id ?? 'nova'} saved={mine} fallback={fallback} />}
  </Panel></div>;
}
