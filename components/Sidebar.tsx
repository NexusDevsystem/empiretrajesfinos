import React from 'react';
import { IMAGES } from '../constants';
import { usePwaInstall } from '../contexts/PwaInstallContext';

interface SidebarProps {
  currentView: string;
  navigateTo: (view: string) => void;
  openWizard: () => void;
  isMobileMenuOpen: boolean;
  setIsMobileMenuOpen: (open: boolean) => void;
  isSidebarCollapsed: boolean;
  setIsSidebarCollapsed: (collapsed: boolean) => void;
  profile: any;
  user: any;
  signOut: () => void;
}

interface MenuItem {
  id: string;
  icon: string;
  label: string;
}

interface MenuGroup {
  id: string;
  label: string;
  icon: string;
  restricted?: boolean;
  items: MenuItem[];
}

const MENU_GROUPS: MenuGroup[] = [
  {
    id: 'overview',
    label: 'Visão Geral',
    icon: 'grid_view',
    items: [
      { id: 'dashboard', icon: 'dashboard', label: 'Dashboard' },
      { id: 'agenda', icon: 'calendar_month', label: 'Agenda' },
      { id: 'availability', icon: 'event_available', label: 'Disponibilidade' },
    ],
  },
  {
    id: 'commercial',
    label: 'Comercial',
    icon: 'group',
    items: [
      { id: 'clients', icon: 'person', label: 'Clientes / CRM' },
      { id: 'contracts', icon: 'description', label: 'Contratos' },
      { id: 'receipts', icon: 'receipt_long', label: 'Recibos' },
    ],
  },
  {
    id: 'operations',
    label: 'Operacional',
    icon: 'checkroom',
    items: [
      { id: 'logistics', icon: 'local_laundry_service', label: 'Logística' },
      { id: 'inventory', icon: 'layers', label: 'Vestuário' },
      { id: 'packages', icon: 'inventory_2', label: 'Pacotes' },
    ],
  },
  {
    id: 'financial',
    label: 'Financeiro',
    icon: 'monetization_on',
    restricted: true,
    items: [
      { id: 'financial', icon: 'account_balance_wallet', label: 'Financeiro' },
      { id: 'reports', icon: 'analytics', label: 'Relatórios Diários' },
      { id: 'payables', icon: 'swap_horiz', label: 'Contas a Pagar' },
    ],
  },
  {
    id: 'system',
    label: 'Sistema',
    icon: 'bar_chart',
    restricted: true,
    items: [
      { id: 'team', icon: 'badge', label: 'Equipe' },
      { id: 'history', icon: 'history', label: 'Histórico' },
      { id: 'settings', icon: 'settings', label: 'Configurações' },
    ],
  },
];

export default function Sidebar({
  currentView,
  navigateTo,
  openWizard,
  isMobileMenuOpen,
  setIsMobileMenuOpen,
  profile,
  user,
  signOut,
}: SidebarProps) {
  const role = profile?.role || user?.role;
  const isPrivileged = role === 'admin' || role === 'gerente';
  const { isStandalone, platform, triggerInstall } = usePwaInstall();

  const visibleGroups = isPrivileged
    ? MENU_GROUPS
    : MENU_GROUPS.filter((g) => !g.restricted);

  const displayName = profile?.full_name || user?.full_name || 'Usuário';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n: string) => n[0])
    .join('')
    .toUpperCase() || 'US';

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 bg-slate-950/40 z-40 md:hidden backdrop-blur-[2px] transition-opacity"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      <aside
        className={`
          fixed inset-y-0 left-0 z-50 flex flex-col shrink-0 w-[254px]
          bg-white border-r border-[#e5e7eb]
          md:static md:my-2.5 md:ml-2.5 md:rounded-2xl md:border md:border-[#e5e7eb]
          md:shadow-[0_1px_3px_rgba(15,23,42,0.04)]
          transition-transform duration-200 ease-out
          ${isMobileMenuOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full md:translate-x-0'}
        `}
      >
        {/* Top Brand Header */}
        <div className="h-16 shrink-0 flex items-center justify-between px-4 border-b border-[#f1f5f9]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="size-8 rounded-lg bg-[#111827] flex items-center justify-center shrink-0 p-1.5">
              {IMAGES.logoShort ? (
                <img
                  src={IMAGES.logoShort}
                  alt="Empire"
                  className="w-full h-full object-contain"
                />
              ) : (
                <span className="material-symbols-outlined text-primary text-[18px]">
                  diamond
                </span>
              )}
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-[13px] font-extrabold tracking-[0.14em] text-[#111827] leading-tight truncate">
                EMPIRE
              </span>
              <span className="text-[10px] font-medium text-[#6b7280] tracking-wide leading-tight truncate">
                Trajes Finos · ERP
              </span>
            </div>
          </div>

          {/* Close Button (Mobile) */}
          <button
            onClick={() => setIsMobileMenuOpen(false)}
            className="md:hidden size-7 rounded-md flex items-center justify-center text-[#9ca3af] hover:text-[#111827] hover:bg-[#f3f4f6]"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Primary CTA */}
        <div className="px-3.5 pt-3.5 pb-1">
          <button
            onClick={() => {
              openWizard();
              setIsMobileMenuOpen(false);
            }}
            className="w-full h-9 px-3 flex items-center justify-center gap-2 bg-[#111827] text-white hover:bg-[#1f2937] active:scale-[0.99] transition-all font-semibold text-[13px] rounded-[10px]"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            <span>Nova Reserva</span>
          </button>
        </div>

        {/* Always-Open Navigation Tree */}
        <nav className="flex-1 overflow-y-auto no-scrollbar px-3 py-2.5 space-y-1.5">
          {visibleGroups.map((group) => {
            const hasActiveChild = group.items.some((item) => item.id === currentView);

            return (
              <div key={group.id} className="select-none">
                {/* Category Header (Always Open) */}
                <div
                  className={`
                    w-full flex items-center gap-3 px-3 py-2 rounded-[10px] transition-colors
                    ${hasActiveChild ? 'bg-[#f2f3f5] text-[#111827]' : 'text-[#1f2937]'}
                  `}
                >
                  <span
                    className={`material-symbols-outlined icon-filled text-[19px] shrink-0 ${
                      hasActiveChild ? 'text-[#111827]' : 'text-[#6b7280]'
                    }`}
                  >
                    {group.icon}
                  </span>
                  <span
                    className={`text-[13px] leading-none truncate ${
                      hasActiveChild ? 'font-semibold text-[#111827]' : 'font-semibold text-[#374151]'
                    }`}
                  >
                    {group.label}
                  </span>
                </div>

                {/* Tree Children (Always Visible) */}
                <div className="ml-[21px] pl-3.5 mt-1 mb-1 border-l border-[#e5e7eb] space-y-0.5">
                  {group.items.map((item) => {
                    const isActive = currentView === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          navigateTo(item.id);
                          setIsMobileMenuOpen(false);
                        }}
                        className={`
                          w-full flex items-center gap-3 px-2.5 py-2.5 md:py-[6px] rounded-[8px] transition-colors text-left group/nav active:scale-[0.99]
                          focus:outline-none focus-visible:bg-[#f3f4f6]
                          ${
                            isActive
                              ? 'bg-[#f2f3f5] text-[#111827] font-semibold'
                              : 'text-[#374151] hover:bg-[#f9fafb] hover:text-[#111827] font-medium'
                          }
                        `}
                      >
                        <span
                          className={`material-symbols-outlined icon-filled text-[17px] shrink-0 transition-colors ${
                            isActive
                              ? 'text-[#111827]'
                              : 'text-[#6b7280] group-hover/nav:text-[#111827]'
                          }`}
                        >
                          {item.icon}
                        </span>
                        <span className="text-[12.5px] leading-none truncate">
                          {item.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Install PWA CTA (Hidden when already installed) */}
        {!isStandalone && (
          <div className="shrink-0 px-3 pb-2">
            <button
              type="button"
              onClick={() => {
                triggerInstall();
                setIsMobileMenuOpen(false);
              }}
              className="w-full flex items-center justify-between px-3 py-2 rounded-[10px] border border-[#e5e7eb] bg-[#fafafa] hover:bg-[#f2f3f5] text-[#111827] transition-colors group/pwa"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className="material-symbols-outlined icon-filled text-[18px] text-[#374151] group-hover/pwa:text-[#111827]">
                  {platform === 'desktop' ? 'install_desktop' : 'add_to_home_screen'}
                </span>
                <span className="text-[12.5px] font-semibold leading-none truncate">
                  Baixar Aplicativo
                </span>
              </span>
              <span className="text-[10px] font-medium text-[#6b7280] shrink-0">
                {platform === 'desktop' ? 'PC' : 'Celular'}
              </span>
            </button>
          </div>
        )}

        {/* Bottom User Profile */}
        <div className="shrink-0 border-t border-[#f1f5f9] p-2.5 pb-safe md:pb-2.5">
          <div className="flex items-center gap-2.5 px-2 py-1.5 rounded-[10px] hover:bg-[#f9fafb] transition-colors">
            {profile?.avatar_url ? (
              <div
                className="size-8 rounded-lg bg-cover bg-center border border-[#e5e7eb] shrink-0"
                style={{ backgroundImage: `url('${profile.avatar_url}')` }}
              />
            ) : (
              <div className="size-8 rounded-lg bg-[#111827] text-white flex items-center justify-center font-semibold text-[11px] shrink-0">
                {initials}
              </div>
            )}

            <div className="flex flex-col min-w-0 flex-1">
              <p className="text-[12.5px] font-semibold text-[#111827] truncate leading-tight">
                {displayName}
              </p>
              <p className="text-[10px] font-medium text-[#6b7280] truncate uppercase tracking-wider leading-tight mt-0.5">
                {role || 'Visitante'} · v1.0
              </p>
            </div>

            <button
              onClick={() => {
                if (confirm('Deseja realmente sair?')) {
                  signOut();
                }
              }}
              title="Sair"
              className="size-7 shrink-0 flex items-center justify-center rounded-md text-[#9ca3af] hover:text-red-600 hover:bg-red-50 transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">logout</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
