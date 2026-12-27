import { Bell, Plus, Wallet } from 'lucide-react';
import type { ActiveTab } from '../types';

interface BottomNavProps {
  activeTab: ActiveTab;
  alertsCount: number;
  onTabChange: (tab: ActiveTab) => void;
}

const TAB_INDEX: Record<ActiveTab, number> = {
  vault: 0,
  scan: 1,
  alerts: 2,
};

export function BottomNav({ activeTab, alertsCount, onTabChange }: BottomNavProps) {
  const activeIdx = TAB_INDEX[activeTab];

  const navItemClass = (isActive: boolean) =>
    `relative flex flex-col items-center justify-center min-h-[52px] gap-1 transition-all duration-[400ms] ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D5851F] ${
      isActive ? 'text-[#5A3E2B]' : 'text-[#765B48] hover:text-[#5A3E2B]'
    }`;

  return (
    <nav
      aria-label="Primary navigation"
      className="shrink-0 w-full z-40 bg-[#FAF6EE] border-t border-[#DFC7A4] pb-safe"
    >
      {/* Sliding active indicator bar */}
      <div className="relative grid grid-cols-3 h-[60px]">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 w-1/3 h-[2.5px] flex justify-center transition-transform duration-[400ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ transform: `translate3d(${activeIdx * 100}%, 0, 0)` }}
        >
          <span className="w-10 h-full rounded-full bg-[#D5851F]" />
        </span>

        <button
          type="button"
          onClick={() => onTabChange('vault')}
          aria-current={activeTab === 'vault' ? 'page' : undefined}
          className={navItemClass(activeTab === 'vault')}
        >
          <Wallet
            className={`h-5 w-5 transition-transform duration-[400ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
              activeTab === 'vault' ? 'scale-105 text-[#8F5610]' : 'scale-100'
            }`}
            strokeWidth={activeTab === 'vault' ? 2.2 : 1.75}
            aria-hidden="true"
          />
          <span className="text-[11px] font-medium leading-none">Vault</span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange('scan')}
          aria-current={activeTab === 'scan' ? 'page' : undefined}
          className="flex flex-col items-center justify-center min-h-[52px] gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D5851F]"
        >
          <span
            className={`flex items-center justify-center h-8 w-12 rounded-xl transition-all duration-[400ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
              activeTab === 'scan'
                ? 'bg-[#5A3E2B] text-[#FAF6EE] scale-105'
                : 'bg-[#D5851F]/22 text-[#78460C] hover:bg-[#D5851F]/35 scale-100'
            }`}
          >
            <Plus className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
          </span>
          <span
            className={`text-[11px] font-medium leading-none transition-colors duration-[400ms] ${
              activeTab === 'scan' ? 'text-[#5A3E2B]' : 'text-[#765B48]'
            }`}
          >
            Add / Scan
          </span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange('alerts')}
          aria-current={activeTab === 'alerts' ? 'page' : undefined}
          className={navItemClass(activeTab === 'alerts')}
        >
          <span className="relative inline-flex items-center justify-center">
            <Bell
              className={`h-5 w-5 transition-transform duration-[400ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                activeTab === 'alerts' ? 'scale-105 text-[#8F5610]' : 'scale-100'
              }`}
              strokeWidth={activeTab === 'alerts' ? 2.2 : 1.75}
              aria-hidden="true"
            />
            {alertsCount > 0 && (
              <span
                data-testid="alerts-badge"
                className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D5851F] text-[#3D2818] text-[10px] font-bold flex items-center justify-center tabular-nums leading-none"
              >
                {alertsCount > 99 ? '99+' : alertsCount}
              </span>
            )}
          </span>
          <span className="text-[11px] font-medium leading-none">Alerts</span>
        </button>
      </div>
    </nav>
  );
}
