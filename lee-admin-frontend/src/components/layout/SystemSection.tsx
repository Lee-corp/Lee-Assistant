import { Outlet } from 'react-router-dom';
import SubNav from './SubNav';

const tabs = [
  { label: 'Prompts', to: '/system/prompts' },
  { label: 'Sync Status', to: '/system/sync-status' },
  { label: 'Knowledge Base', to: '/system/knowledge-base' },
  { label: 'Integrations', to: '/system/integrations' },
];

export default function SystemSection() {
  return (
    <>
      <SubNav tabs={tabs} />
      <main className="flex-1 overflow-auto p-6 bg-gradient-to-br from-gray-50 to-gray-100">
        <Outlet />
      </main>
    </>
  );
}
