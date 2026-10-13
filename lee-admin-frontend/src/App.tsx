import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom';
import AuthGuard from '@/components/auth/AuthGuard';
import LoginPage from '@/pages/login/LoginPage';
import AuthCallbackPage from '@/pages/auth-callback/AuthCallbackPage';
import AdminLayout from '@/components/layout/AdminLayout';
import DataSection from '@/components/layout/DataSection';
import AiSection from '@/components/layout/AiSection';
import SystemSection from '@/components/layout/SystemSection';
import DashboardPage from '@/pages/dashboard/DashboardPage';
import UsersListPage from '@/pages/users/UsersListPage';
import UserDetailPage from '@/pages/users/UserDetailPage';
import OrganizationsPage from '@/pages/organizations/OrganizationsPage';
import OpportunitiesListPage from '@/pages/opportunities/OpportunitiesListPage';
import OpportunityDetailPage from '@/pages/opportunities/OpportunityDetailPage';
import CostDashboardPage from '@/pages/cost-dashboard/CostDashboardPage';
import ConversationsListPage from '@/pages/conversations/ConversationsListPage';
import ConversationDetailPage from '@/pages/conversations/ConversationDetailPage';
import PromptsListPage from '@/pages/prompts/PromptsListPage';
import PromptDetailPage from '@/pages/prompts/PromptDetailPage';
import SyncStatusListPage from '@/pages/sync-status/SyncStatusListPage';
import SyncStatusDetailPage from '@/pages/sync-status/SyncStatusDetailPage';
import KnowledgeBasePage from '@/pages/knowledge-base/KnowledgeBasePage';
import IntegrationsPage from '@/pages/system/integrations/IntegrationsPage';

const router = createBrowserRouter([
  { path: '/login', Component: LoginPage },
  { path: '/auth/callback', Component: AuthCallbackPage },
  {
    path: '/',
    Component: AuthGuard,
    children: [{
    path: '/',
    Component: AdminLayout,
    children: [
      { index: true, element: <Navigate to="/dashboard" replace /> },
      {
        path: 'dashboard',
        element: (
          <main className="flex-1 overflow-auto p-6 bg-gradient-to-br from-gray-50 to-gray-100">
            <DashboardPage />
          </main>
        ),
      },
      {
        path: 'data',
        Component: DataSection,
        children: [
          { index: true, element: <Navigate to="/data/users" replace /> },
          { path: 'users', Component: UsersListPage },
          { path: 'users/new', Component: UserDetailPage },
          { path: 'users/:id', Component: UserDetailPage },
          { path: 'organizations', Component: OrganizationsPage },
          { path: 'opportunities', Component: OpportunitiesListPage },
          { path: 'opportunities/:id', Component: OpportunityDetailPage },
        ],
      },
      {
        path: 'ai',
        Component: AiSection,
        children: [
          { index: true, element: <Navigate to="/ai/cost-dashboard" replace /> },
          { path: 'cost-dashboard', Component: CostDashboardPage },
          { path: 'conversations', Component: ConversationsListPage },
          { path: 'conversations/:id', Component: ConversationDetailPage },
        ],
      },
      {
        path: 'system',
        Component: SystemSection,
        children: [
          { index: true, element: <Navigate to="/system/prompts" replace /> },
          { path: 'prompts', Component: PromptsListPage },
          { path: 'prompts/new', Component: PromptDetailPage },
          { path: 'prompts/:id', Component: PromptDetailPage },
          { path: 'sync-status', Component: SyncStatusListPage },
          { path: 'sync-status/:id', Component: SyncStatusDetailPage },
          { path: 'knowledge-base', Component: KnowledgeBasePage },
          { path: 'integrations', Component: IntegrationsPage },
        ],
      },
    ],
    }],
  },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
