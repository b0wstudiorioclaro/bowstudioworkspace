import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { EmptyState } from '@/components/ui/Feedback';
import { Panel } from '@/components/ui/Layout';

export default function NotFoundPage() {
  return <Panel><EmptyState icon={Compass} title="Página não encontrada" text="O endereço não existe ou você não tem acesso a ele." action={<Link className="btn btn-primary" to="/">Ir para a visão geral</Link>} /></Panel>;
}
