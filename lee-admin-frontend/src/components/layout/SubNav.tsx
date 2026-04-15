import { NavLink } from 'react-router-dom';
import { cn } from '@/lib/utils';

interface Tab {
  label: string;
  to: string;
}

export default function SubNav({ tabs }: { tabs: Tab[] }) {
  return (
    <div className="border-b bg-card/50 px-6">
      <nav className="flex gap-6">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) =>
              cn(
                "py-3 text-sm font-medium border-b-2 transition-colors",
                isActive
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
