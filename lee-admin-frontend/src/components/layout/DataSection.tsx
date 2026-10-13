import { Outlet } from 'react-router-dom';
import SubNav from './SubNav';

const tabs = [
  { label: 'Users & Accounts', to: '/data/users' },
  { label: 'Organizations', to: '/data/organizations' },
  { label: 'Opportunities', to: '/data/opportunities' },
];

export default function DataSection() {
  return (
    <>
      <SubNav tabs={tabs} />
      <main className="flex-1 overflow-auto p-6 bg-gradient-to-br from-gray-50 to-gray-100">
        <Outlet />
      </main>
    </>
  );
}
