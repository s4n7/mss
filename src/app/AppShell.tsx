// App shell: sidebar navigation + top bar. Renders the active module.
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from './auth';
import { checkSessionTimeout } from '@/security/session';
import { useEffect } from 'react';

interface NavItem {
  to: string;
  label: string;
  icon: string;
}

const NAV: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: '◈' },
  { to: '/patients', label: 'Patients', icon: '⚲' },
  { to: '/pregnancies', label: 'Pregnancies', icon: '♁' },
  { to: '/samples', label: 'Samples', icon: '☣' },
  { to: '/screening', label: 'Screening', icon: '⚖' },
  { to: '/laboratory', label: 'Laboratory', icon: '⚗' },
  { to: '/biomarkers', label: 'Biomarkers', icon: '⬡' },
  { to: '/reference-data', label: 'Reference data', icon: '≣' },
  { to: '/mom-workbench', label: 'MoM workbench', icon: '∑' },
  { to: '/correction-factors', label: 'Correction factors', icon: 'Δ' },
  { to: '/quality-control', label: 'Quality control', icon: '◉' },
  { to: '/risk', label: 'Risk calculator', icon: '⚑' },
  { to: '/risk-config', label: 'Risk config', icon: '⊞' },
  { to: '/reports', label: 'Reports', icon: '📄' },
  { to: '/audit', label: 'Audit', icon: '⌚' },
  { to: '/settings', label: 'Settings', icon: '⚙' },
];

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    // Activity-driven timeout: check on user interaction.
    const handler = () => checkSessionTimeout();
    window.addEventListener('click', handler);
    window.addEventListener('keydown', handler);
    return () => {
      window.removeEventListener('click', handler);
      window.removeEventListener('keydown', handler);
    };
  }, []);

  return (
    <div className="flex h-full">
      <aside className="w-60 bg-navy-800 text-navy-100 flex flex-col flex-shrink-0">
        <div className="px-4 py-4 border-b border-navy-700">
          <div className="flex items-center gap-2">
            <span className="text-xl">🛡</span>
            <div>
              <div className="font-semibold text-white">M-Screen R</div>
              <div className="text-xs text-navy-300">Prenatal screening LIMS</div>
            </div>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto py-2">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-4 py-2 text-sm hover:bg-navy-700 ${
                  isActive ? 'bg-navy-700 text-white border-l-4 border-navy-300' : 'border-l-4 border-transparent'
                }`
              }
            >
              <span className="w-4 text-center">{item.icon}</span>
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="px-4 py-3 border-t border-navy-700 text-xs">
          <div className="text-navy-300">Signed in as</div>
          <div className="text-white font-medium truncate">{user?.displayName ?? '—'}</div>
          <div className="text-navy-400">{user?.role}</div>
          <button
            className="mt-2 text-xs text-navy-200 hover:text-white underline"
            onClick={() => {
              logout();
              navigate('/');
            }}
          >
            Lock session
          </button>
        </div>
      </aside>
      <main className="flex-1 overflow-y-auto p-6">
        <Outlet />
      </main>
    </div>
  );
}
