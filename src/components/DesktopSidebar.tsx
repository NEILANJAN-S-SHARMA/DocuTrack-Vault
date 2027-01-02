import { Bell, Lock, Plus, Settings, ShieldCheck, Wallet } from 'lucide-react';
import type { ActiveTab } from '../types';

interface DesktopSidebarProps {
  activeTab: ActiveTab;
  alertsCount: number;
  securityEnabled: boolean;
  accountName?: string | null;
  accountEmail?: string | null;
  onTabChange: (tab: ActiveTab) => void;
  onLockNow: () => void;
  onOpenSettings: () => void;
}

export function DesktopSidebar({
  activeTab,
  alertsCount,
  securityEnabled,
  accountName,
  accountEmail,
  onTabChange,
  onLockNow,
  onOpenSettings,
}: DesktopSidebarProps) {
  const displayName = accountName?.trim() || accountEmail?.split('@')[0] || 'Account';
  const initial = displayName.charAt(0).toUpperCase();

  const navButtonClass = (isActive: boolean) =>
    `w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5851F] ${
      isActive
        ? 'bg-[#D5851F]/22 text-[#FAF6EE] shadow-[inset_0_0_0_1px_rgba(213,133,31,0.45)]'
        : 'text-[#F2E5D0]/82 hover:bg-[#473021] hover:text-[#FAF6EE]'
    }`;

  return (
    <aside
      aria-label="Desktop navigation"
      className="hidden md:flex md:w-[236px] lg:w-[256px] shrink-0 h-full bg-[#5A3E2B] border-r border-[#473021] flex-col"
    >
      {/* Brand Header */}
      <div className="h-16 px-5 border-b border-[#D5851F]/22 flex items-center shrink-0">
        <button
          type="button"
          onClick={() => onTabChange('vault')}
          className="flex items-center gap-2.5 text-left min-w-0 rounded-lg py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5851F]"
        >
          <span className="h-8 w-8 rounded-lg bg-[#D5851F] text-[#3D2818] flex items-center justify-center shrink-0">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="text-[15px] font-semibold tracking-tight text-[#FAF6EE] whitespace-nowrap truncate">
            DocuTrack<span className="text-[#D5851F]">.</span> Vault
          </span>
        </button>
      </div>

      {/* Primary Links */}
      <nav className="flex-1 p-3.5 space-y-1">
        <button
          type="button"
          onClick={() => onTabChange('vault')}
          aria-current={activeTab === 'vault' ? 'page' : undefined}
          className={navButtonClass(activeTab === 'vault')}
        >
          <span className="flex items-center gap-3">
            <Wallet
              className={`h-4 w-4 shrink-0 ${activeTab === 'vault' ? 'text-[#D5851F]' : ''}`}
              strokeWidth={activeTab === 'vault' ? 2.2 : 1.8}
              aria-hidden="true"
            />
            <span>Vault</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange('scan')}
          aria-current={activeTab === 'scan' ? 'page' : undefined}
          className={navButtonClass(activeTab === 'scan')}
        >
          <span className="flex items-center gap-3">
            <Plus
              className={`h-4 w-4 shrink-0 ${activeTab === 'scan' ? 'text-[#D5851F]' : ''}`}
              strokeWidth={activeTab === 'scan' ? 2.2 : 1.8}
              aria-hidden="true"
            />
            <span>Add / Scan</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange('alerts')}
          aria-current={activeTab === 'alerts' ? 'page' : undefined}
          className={navButtonClass(activeTab === 'alerts')}
        >
          <span className="flex items-center gap-3">
            <Bell
              className={`h-4 w-4 shrink-0 ${activeTab === 'alerts' ? 'text-[#D5851F]' : ''}`}
              strokeWidth={activeTab === 'alerts' ? 2.2 : 1.8}
              aria-hidden="true"
            />
            <span>Alerts</span>
          </span>
          {alertsCount > 0 && (
            <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#D5851F] text-[#3D2818] text-[11px] font-bold flex items-center justify-center tabular-nums leading-none">
              {alertsCount > 99 ? '99+' : alertsCount}
            </span>
          )}
        </button>
      </nav>

      {/* Utility Actions & Account Summary */}
      <div className="p-3.5 border-t border-[#D5851F]/22 space-y-1 shrink-0">
        <button
          type="button"
          onClick={onLockNow}
          title={securityEnabled ? 'Lock vault with your PIN' : 'Set up a 4-digit PIN to lock your vault'}
          className="w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm font-medium text-[#F2E5D0]/82 hover:bg-[#473021] hover:text-[#FAF6EE] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5851F]"
        >
          <Lock className="h-4 w-4 shrink-0 text-[#D5851F]" aria-hidden="true" />
          <span>Lock Vault (PIN)</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm font-medium text-[#F2E5D0]/82 hover:bg-[#473021] hover:text-[#FAF6EE] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5851F]"
        >
          <Settings className="h-4 w-4 shrink-0 text-[#D5851F]" aria-hidden="true" />
          <span>Settings</span>
        </button>

        <div className="pt-2.5 mt-2 border-t border-[#D5851F]/22 px-2 flex items-center gap-2.5 min-w-0">
          <span className="h-8 w-8 rounded-full bg-[#D5851F]/22 border border-[#D5851F]/45 text-[#FBF1E3] text-xs font-semibold flex items-center justify-center shrink-0">
            {initial}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[#FAF6EE] truncate">{displayName}</p>
            {accountEmail && (
              <p className="text-[11px] text-[#F2E5D0]/72 truncate">{accountEmail}</p>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
