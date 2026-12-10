import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { friendlyError, supabase } from '@/lib/supabase';
import { useCurrentOrg, useOrg } from '@/contexts/OrgContext';
import { useTheme, type ThemePreference } from '@/contexts/ThemeContext';
import { useToast } from '@/contexts/ToastContext';
import { Button } from '@/components/ui/Button';
import { TextArea, TextField } from '@/components/ui/Field';
import { PageHeader, Panel, Segmented } from '@/components/ui/Layout';
import { cn } from '@/utils/format';
import { MembersSection } from '@/features/settings/MembersSection';
import { BackupSection } from '@/features/settings/BackupSection';

type SectionId = 'organizacao' | 'aparencia' | 'acessos' | 'financeiro' | 'backup' | 'privacidade';

export default function SettingsPage() {
  const { can, membership, orgId } = useCurrentOrg();
  const { reload } = useOrg();
  const { preference, setPreference } = useTheme();
  const notify = useToast();
  const sections = ([['organizacao', 'Organização', can.owner], ['aparencia', 'Aparência', true], ['acessos', 'Equipe e acessos', can.manageMembers], ['financeiro', 'Financeiro', can.finance], ['backup', 'Backup e migração', can.staff], ['privacidade', 'Privacidade', true]] as Array<[SectionId, string, boolean]>).filter(([, , show]) => show);
  const [params] = useSearchParams();
  const [active, setActive] = useState<SectionId>(() => sections.find(([id]) => id === params.get('secao'))?.[0] ?? sections[0][0]);
  const [orgName, setOrgName] = useState(membership.organization?.name || '');
  const [financeSettings, setFinanceSettings] = useState({ pix_key: '', receiver_name: '', invoice_notes: '' });

  useEffect(() => {
    if (!can.finance) return;
    supabase.from('finance_settings').select('pix_key, receiver_name, invoice_notes').eq('organization_id', orgId).maybeSingle()
      .then(({ data }) => data && setFinanceSettings({ pix_key: data.pix_key || '', receiver_name: data.receiver_name || '', invoice_notes: data.invoice_notes || '' }));
  }, [can.finance, orgId]);

  const saveOrg = async (event: FormEvent) => {
    event.preventDefault();
    const { error } = await supabase.from('organizations').update({ name: orgName.trim() }).eq('id', orgId);
    if (error) notify(friendlyError(error), { error: true }); else { notify('Organização atualizada'); void reload(); }
  };
  const saveFinance = async (event: FormEvent) => {
    event.preventDefault();
    const { error } = await supabase.from('finance_settings').upsert({ organization_id: orgId, ...financeSettings });
    if (error) notify(friendlyError(error), { error: true }); else notify('Dados de cobrança salvos');
  };

  return (
    <>
      <PageHeader title="Configurações" />
      <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label="Seções das configurações" className="flex gap-1 overflow-x-auto lg:flex-col">
          {sections.map(([id, label]) => <button key={id} type="button" aria-current={active === id ? 'page' : undefined} onClick={() => setActive(id)} className={cn('nav-link whitespace-nowrap', active === id && 'active')}>{label}</button>)}
        </nav>
        <Panel title={sections.find(([id]) => id === active)?.[1]}>
          {active === 'organizacao' && <form onSubmit={saveOrg} className="grid max-w-md gap-4"><TextField label="Nome da organização" required value={orgName} onChange={event => setOrgName(event.target.value)} /><Button variant="primary" type="submit" className="justify-self-start">Salvar</Button></form>}
          {active === 'aparencia' && <div className="grid gap-2"><span className="text-[13px] font-bold text-[var(--muted)]">Tema</span><Segmented<ThemePreference> label="Tema" value={preference} onChange={setPreference} options={[{ value: 'system', label: 'Sistema' }, { value: 'light', label: 'Claro' }, { value: 'dark', label: 'Escuro' }]} /><small className="text-[var(--muted)]">A preferência fica salva neste navegador.</small></div>}
          {active === 'acessos' && <MembersSection />}
          {active === 'financeiro' && <form onSubmit={saveFinance} className="grid max-w-xl gap-4">
            <TextField label="Chave Pix ou dados bancários" value={financeSettings.pix_key} onChange={event => setFinanceSettings({ ...financeSettings, pix_key: event.target.value })} />
            <TextField label="Favorecido (nome e CNPJ)" value={financeSettings.receiver_name} onChange={event => setFinanceSettings({ ...financeSettings, receiver_name: event.target.value })} />
            <TextArea label="Observações padrão da nota de cobrança" value={financeSettings.invoice_notes} onChange={event => setFinanceSettings({ ...financeSettings, invoice_notes: event.target.value })} />
            <Button variant="primary" type="submit" className="justify-self-start">Salvar</Button></form>}
          {active === 'backup' && <BackupSection />}
          {active === 'privacidade' && <div className="grid gap-2 text-[var(--muted)]"><p>Seus dados de conta ficam no Supabase Authentication e o perfil na organização. Para excluir sua conta, peça ao owner da organização; o pedido é atendido no painel do Supabase.</p><p>Os registros de clientes ficam isolados por organização no banco (Row Level Security).</p></div>}
        </Panel>
      </div>
    </>
  );
}
