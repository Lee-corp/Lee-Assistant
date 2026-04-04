import { NavLink, useLocation } from 'react-router-dom';
import { LayoutDashboard, Database, MessageSquare, Settings } from 'lucide-react';
import { cn } from '@/lib/utils';

const navItems = [
  { label: 'Dashboard', icon: LayoutDashboard, to: '/dashboard', prefix: '/dashboard' },
  { label: 'Data', icon: Database, to: '/data/users', prefix: '/data' },
  { label: 'AI', icon: MessageSquare, to: '/ai/cost-dashboard', prefix: '/ai' },
  { label: 'System', icon: Settings, to: '/system/prompts', prefix: '/system' },
];

export default function Sidebar() {
  const { pathname } = useLocation();

  return (
    <aside className="w-16 lg:w-56 border-r border-sidebar-border bg-sidebar flex flex-col shrink-0">
      <div className="p-4 border-b border-sidebar-border">
        <h1 className="text-lg font-bold hidden lg:flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-r from-indigo-500 to-purple-500" />
          Lee Admin
        </h1>
        <span className="text-lg font-bold lg:hidden block text-center bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent">L</span>
      </div>
      <nav className="flex-1 p-2 space-y-1">
        {navItems.map((item) => {
          const isActive = pathname.startsWith(item.prefix);
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={() =>
                cn(
                  "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors relative",
                  isActive
                    ? "bg-primary/10 text-primary"
                    : "text-sidebar-foreground/60 hover:bg-accent hover:text-sidebar-foreground"
                )
              }
            >
              {isActive && (
                <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-4 bg-primary rounded-full" />
              )}
              <item.icon className="h-5 w-5 shrink-0" />
              <span className="hidden lg:inline">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </aside>
  );
}
