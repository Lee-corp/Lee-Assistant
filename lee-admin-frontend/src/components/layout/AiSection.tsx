import { Outlet } from 'react-router-dom';
import SubNav from './SubNav';

const tabs = [
  { label: 'Cost Dashboard', to: '/ai/cost-dashboard' },
  { label: 'Conversations', to: '/ai/conversations' },
];

export default function AiSection() {
  return (
    <>
      <SubNav tabs={tabs} />
      <main className="flex-1 overflow-auto p-6 bg-gradient-to-br from-gray-50 to-gray-100">
        <Outlet />
      </main>
    </>
  );
}
