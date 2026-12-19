import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { OrgProvider, useOrg } from '@/contexts/OrgContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { ToastProvider } from '@/contexts/ToastContext';
import { ConfirmProvider } from '@/components/ui/Confirm';
import { Skeleton } from '@/components/ui/Feedback';
import { AppLayout } from '@/layouts/AppLayout';
import { routeRule } from '@/layouts/navigation';
import type { Permissions } from '@/utils/permissions';
import { SetupPage } from '@/pages/SetupPage';

// Cada página vira um arquivo separado na build (code splitting).
const LoginPage = lazy(() => import('@/pages/auth/LoginPage'));
const InvitePage = lazy(() => import('@/pages/auth/InvitePage'));
const SignupPage = lazy(() => import('@/pages/auth/SignupPage'));
const ForgotPasswordPage = lazy(() => import('@/pages/auth/PasswordPages').then(module => ({ default: module.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import('@/pages/auth/PasswordPages').then(module => ({ default: module.ResetPasswordPage })));
const PublicBriefingPage = lazy(() => import('@/features/briefings/PublicBriefingPage'));
const DashboardPage = lazy(() => import('@/features/dashboard/DashboardPage'));
const BoardPage = lazy(() => import('@/features/tasks/BoardPage'));
const TasksPage = lazy(() => import('@/features/tasks/TasksPage'));
const ClientsPage = lazy(() => import('@/features/clients/ClientsPage'));
const ClientDetailPage = lazy(() => import('@/features/clients/ClientDetailPage'));
const ProjectsPage = lazy(() => import('@/features/projects/ProjectsPage'));
const BriefingsPage = lazy(() => import('@/features/briefings/BriefingsPage'));
const BriefingDetailPage = lazy(() => import('@/features/briefings/BriefingDetailPage'));
const CalendarPage = lazy(() => import('@/features/calendar/CalendarPage'));
const ApprovalsPage = lazy(() => import('@/features/approvals/ApprovalsPage'));
const SocialPage = lazy(() => import('@/features/social/SocialPage'));
const TrafficPage = lazy(() => import('@/features/traffic/TrafficPage'));
const LandingPagesPage = lazy(() => import('@/features/landing/LandingPagesPage'));
const Proposals = lazy(() => import('@/features/proposals/Proposals'));
const ContractsPage = lazy(() => import('@/features/contracts/ContractsPage'));
const SignContractPage = lazy(() => import('@/features/contracts/SignContractPage'));
const MapsPage = lazy(() => import('@/features/maps/MapsPage'));
const CrmPage = lazy(() => import('@/features/crm/CrmPage'));
const FinancePage = lazy(() => import('@/features/finance/FinancePage'));
const ReportsPage = lazy(() => import('@/features/finance/ReportsPage'));
const TeamPage = lazy(() => import('@/features/team/TeamPage'));
const NotificationsPage = lazy(() => import('@/features/notifications/NotificationsPage'));
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage'));
const ProfilePage = lazy(() => import('@/features/settings/ProfilePage'));
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'));

const Loading = () => <div className="mx-auto max-w-3xl p-8"><Skeleton rows={6} /></div>;

/** Rota privada: sem sessão vai para o login; sem organização vai para a configuração inicial. */
function Protected() {
  const { session, loading } = useAuth();
  const { current, loading: orgLoading } = useOrg();
  const location = useLocation();
  if (loading || (session && orgLoading)) return <Loading />;
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (!current) return <SetupPage />;
  return <AppLayout />;
}

/** Páginas que exigem permissão (o banco também bloqueia; aqui é só para não mostrar tela vazia). */
function Allow({ when, children }: { when: (can: Permissions) => boolean; children: ReactNode }) {
  const { can } = useOrg();
  return when(can) ? <>{children}</> : <Navigate to="/" replace />;
}

function PublicOnly({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth();
  if (loading) return <Loading />;
  return session ? <Navigate to="/" replace /> : <>{children}</>;
}

/** O link de recuperação abre uma sessão especial: leva direto para a troca de senha. */
function RecoveryRedirect() {
  const { recovering } = useAuth();
  const navigate = useNavigate();
  useEffect(() => { if (recovering) navigate('/redefinir-senha', { replace: true }); }, [recovering, navigate]);
  return null;
}

function AppRoutes() {
  return (
    <Suspense fallback={<Loading />}>
      <RecoveryRedirect />
      <Routes>
        <Route path="/p/:slug/:token" element={<Proposals publicView />} />
        <Route path="/b/:token" element={<PublicBriefingPage />} />
        <Route path="/assinar/:token" element={<SignContractPage />} />
        <Route path="/login" element={<PublicOnly><LoginPage /></PublicOnly>} />
        <Route path="/criar-conta" element={<PublicOnly><SignupPage /></PublicOnly>} />
        <Route path="/convite/:token" element={<InvitePage />} />
        <Route path="/recuperar-senha" element={<PublicOnly><ForgotPasswordPage /></PublicOnly>} />
        <Route path="/redefinir-senha" element={<ResetPasswordPage />} />
        <Route element={<Protected />}>
          <Route index element={<DashboardPage />} />
          <Route path="quadro" element={<Allow when={routeRule('/quadro')}><BoardPage /></Allow>} />
          <Route path="demandas" element={<TasksPage />} />
          <Route path="clientes" element={<Allow when={routeRule('/clientes')}><ClientsPage /></Allow>} />
          <Route path="clientes/:id" element={<Allow when={routeRule('/clientes')}><ClientDetailPage /></Allow>} />
          <Route path="projetos" element={<Allow when={routeRule('/projetos')}><ProjectsPage /></Allow>} />
          <Route path="briefings" element={<Allow when={routeRule('/briefings')}><BriefingsPage /></Allow>} />
          <Route path="briefings/:id" element={<Allow when={routeRule('/briefings')}><BriefingDetailPage /></Allow>} />
          <Route path="calendario" element={<Allow when={routeRule('/calendario')}><CalendarPage /></Allow>} />
          <Route path="aprovacoes" element={<Allow when={routeRule('/aprovacoes')}><ApprovalsPage /></Allow>} />
          <Route path="social" element={<Allow when={routeRule('/social')}><SocialPage /></Allow>} />
          <Route path="trafego" element={<Allow when={routeRule('/trafego')}><TrafficPage /></Allow>} />
          <Route path="landing-pages" element={<Allow when={routeRule('/landing-pages')}><LandingPagesPage /></Allow>} />
          <Route path="propostas" element={<Allow when={routeRule('/propostas')}><Proposals /></Allow>} />
          <Route path="contratos/:id?" element={<Allow when={routeRule('/contratos')}><ContractsPage /></Allow>} />
          <Route path="mapa-mental/:id?" element={<Allow when={routeRule('/mapa-mental')}><MapsPage /></Allow>} />
          <Route path="crm" element={<Allow when={routeRule('/crm')}><CrmPage /></Allow>} />
          <Route path="financeiro" element={<Allow when={routeRule('/financeiro')}><FinancePage /></Allow>} />
          <Route path="relatorios" element={<Allow when={routeRule('/relatorios')}><ReportsPage /></Allow>} />
          <Route path="equipe" element={<Allow when={routeRule('/equipe')}><TeamPage /></Allow>} />
          <Route path="notificacoes" element={<NotificationsPage />} />
          <Route path="configuracoes" element={<SettingsPage />} />
          <Route path="perfil" element={<ProfilePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <OrgProvider>
          <ToastProvider>
            <ConfirmProvider>
              <HashRouter><AppRoutes /></HashRouter>
            </ConfirmProvider>
          </ToastProvider>
        </OrgProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
