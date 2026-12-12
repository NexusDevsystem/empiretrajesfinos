import React, { useState } from 'react';
import Packages from './components/Packages';
import { IMAGES } from './constants';
import { useApp } from './contexts/AppContext';
import { ToastProvider } from './contexts/ToastContext';
import { AppProvider } from './contexts/AppContext';
import { PackageProvider } from './contexts/PackageContext';
import LoginScreen from './components/LoginScreen';
import NewContractModal from './components/NewContractModal';
import Dashboard from './components/Dashboard';
import Inventory from './components/Inventory';
import Agenda from './components/Agenda';
import Logistics from './components/Logistics';
import Contracts from './components/Contracts';
import Clients from './components/Clients';
import Financial from './components/Financial';
import Team from './components/Team';
import Settings from './components/Settings';
import AvailabilitySearch from './components/AvailabilitySearch';

import PendingApprovalScreen from './components/PendingApprovalScreen';
import NotificationBell from './components/NotificationBell';
import SystemHistory from './components/SystemHistory';
import Payables from './components/Payables';
import Receipts from './components/Receipts';
import DailyReports from './components/DailyReports';
import Sidebar from './components/Sidebar';
import { PwaInstallProvider, usePwaInstall } from './contexts/PwaInstallContext';
import { PrivacyProvider, usePrivacy } from './contexts/PrivacyContext';

function AppContent() {
  const { showWizard, openWizard, closeWizard, currentView, navigateTo, user, isLoading, profile, signOut } = useApp();
  const { isStandalone, platform, triggerInstall } = usePwaInstall();
  const { hideValues, togglePrivacy } = usePrivacy();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const role = profile?.role || user?.role;
  const isPrivileged = role === 'admin' || role === 'gerente';
  const restrictedViews = ['financial', 'reports', 'team', 'settings', 'history', 'payables'];

  const VIEW_TITLES: Record<string, string> = {
    dashboard: 'Início',
    agenda: 'Agenda',
    availability: 'Disponibilidade',
    clients: 'Clientes / CRM',
    contracts: 'Contratos',
    receipts: 'Recibos',
    logistics: 'Logística',
    inventory: 'Vestuário',
    packages: 'Pacotes',
    financial: 'Financeiro',
    reports: 'Relatórios Diários',
    payables: 'Contas a Pagar',
    team: 'Equipe',
    history: 'Histórico',
    settings: 'Configurações',
  };

  const primaryBottomIds = ['dashboard', 'agenda', 'availability', 'contracts'];
  const isSecondaryView = !primaryBottomIds.includes(currentView);

  React.useEffect(() => {
    if (user && role && role !== 'pending' && !isPrivileged && restrictedViews.includes(currentView)) {
      navigateTo('agenda');
    }
  }, [user, role, isPrivileged, currentView]);

  if (isLoading) return null; // Or a loading spinner
  if (!user) return <LoginScreen />;

  // Show pending screen if role is 'pending'
  if (profile?.role === 'pending') {
    return <PendingApprovalScreen />;
  }

  const renderView = () => {
    if (!isPrivileged && restrictedViews.includes(currentView)) {
      return <Agenda />;
    }

    switch (currentView) {
      case 'dashboard': return <Dashboard />;
      case 'inventory': return <Inventory />;
      case 'packages': return <Packages />;
      case 'agenda': return <Agenda />;
      case 'logistics': return <Logistics />;
      case 'contracts': return <Contracts />;
      case 'clients': return <Clients />;
      case 'financial': return <Financial />;
      case 'reports': return <DailyReports />;
      case 'team': return <Team />;
      case 'settings': return <Settings />;
      case 'availability': return <AvailabilitySearch />;
      case 'history': return <SystemHistory />;
      case 'payables': return <Payables />;
      case 'receipts': return <Receipts />;
      default: return <Agenda />;
    }
  };

  return (
    <div className="flex h-[100dvh] overflow-hidden">
      <Sidebar
        currentView={currentView}
        navigateTo={navigateTo}
        openWizard={openWizard}
        isMobileMenuOpen={isMobileMenuOpen}
        setIsMobileMenuOpen={setIsMobileMenuOpen}
        isSidebarCollapsed={isSidebarCollapsed}
        setIsSidebarCollapsed={setIsSidebarCollapsed}
        profile={profile}
        user={user}
        signOut={signOut}
      />

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-[100dvh] overflow-hidden relative bg-bg-light">
        {/* Mobile App Header */}
        <header className="md:hidden h-14 bg-white/95 backdrop-blur-md border-b border-[#e5e7eb] flex items-center justify-between px-3.5 shrink-0 z-20 relative">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="size-8 rounded-lg bg-[#111827] flex items-center justify-center shrink-0 p-1.5">
              {IMAGES.logoShort ? (
                <img src={IMAGES.logoShort} alt="Empire" className="w-full h-full object-contain" />
              ) : (
                <span className="material-symbols-outlined text-primary text-[17px]">diamond</span>
              )}
            </div>
            <div className="min-w-0">
              <h1 className="text-[14.5px] font-bold text-[#111827] leading-tight truncate">
                {VIEW_TITLES[currentView] || 'Empire ERP'}
              </h1>
              <p className="text-[10px] font-medium text-[#6b7280] leading-tight truncate">
                Empire Trajes Finos
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={togglePrivacy}
              title={hideValues ? 'Mostrar valores sensíveis' : 'Ocultar valores sensíveis'}
              className={`inline-flex items-center justify-center size-9 rounded-xl border active:scale-95 transition-all ${
                hideValues
                  ? 'border-[#e5e7eb] bg-[#f2f3f5] text-[#111827]'
                  : 'border-[#111827] bg-[#111827] text-white'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">
                {hideValues ? 'visibility_off' : 'visibility'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => openWizard()}
              className="inline-flex items-center gap-1 h-9 px-3 rounded-xl bg-[#111827] text-white active:scale-95 text-[12.5px] font-semibold transition-all"
            >
              <span className="material-symbols-outlined text-[16px]">add</span>
              <span>Reserva</span>
            </button>
            {!isStandalone && (
              <button
                type="button"
                onClick={triggerInstall}
                title="Instalar aplicativo na tela inicial"
                className="inline-flex items-center justify-center size-9 rounded-xl border border-[#e5e7eb] bg-white text-[#111827] active:scale-95 transition-all"
              >
                <span className="material-symbols-outlined text-[18px]">
                  {platform === 'desktop' ? 'install_desktop' : 'add_to_home_screen'}
                </span>
              </button>
            )}
            <NotificationBell />
          </div>
        </header>

        {/* View Content */}
        <div className="flex-1 overflow-y-auto p-3.5 pb-24 md:px-6 md:py-5 scroll-smooth relative flex flex-col">
          {/* Desktop Header / Toolbar - visible on md+ */}
          <div className="hidden md:flex justify-end items-center mb-3 gap-2.5 shrink-0">
            <button
              type="button"
              onClick={togglePrivacy}
              title={hideValues ? 'Mostrar valores sensíveis' : 'Ocultar valores sensíveis'}
              className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border text-xs font-semibold transition-colors shadow-[0_1px_2px_rgba(15,23,42,0.03)] ${
                hideValues
                  ? 'border-[#e5e7eb] bg-white text-[#374151] hover:text-[#111827] hover:bg-[#f2f3f5]'
                  : 'border-[#111827] bg-[#111827] text-white hover:bg-[#1f2937]'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">
                {hideValues ? 'visibility_off' : 'visibility'}
              </span>
              <span>{hideValues ? 'Mostrar valores' : 'Ocultar valores'}</span>
            </button>
            {!isStandalone && (
              <button
                type="button"
                onClick={triggerInstall}
                title="Instalar aplicativo no PC ou celular"
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-[#e5e7eb] bg-white text-[#374151] hover:text-[#111827] hover:bg-[#f2f3f5] text-xs font-semibold transition-colors shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
              >
                <span className="material-symbols-outlined text-[16px]">
                  {platform === 'desktop' ? 'install_desktop' : 'add_to_home_screen'}
                </span>
                <span>Instalar App</span>
              </button>
            )}
            <NotificationBell />
          </div>

          <div className="flex-1 min-h-0">
            {renderView()}
          </div>
        </div>

        {/* Mobile Native Bottom Navigation Bar */}
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#e5e7eb] pb-safe shadow-[0_-4px_16px_rgba(15,23,42,0.05)]">
          <div className="grid grid-cols-5 px-1.5 pt-1">
            {[
              { id: 'dashboard', icon: 'dashboard', label: 'Início' },
              { id: 'agenda', icon: 'calendar_month', label: 'Agenda' },
              { id: 'availability', icon: 'event_available', label: 'Acervo' },
              { id: 'contracts', icon: 'description', label: 'Contratos' },
            ].map((tab) => {
              const active = currentView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    navigateTo(tab.id);
                    setIsMobileMenuOpen(false);
                  }}
                  className={`flex flex-col items-center justify-center py-1.5 min-h-[52px] rounded-xl active:scale-95 transition-all ${
                    active ? 'text-[#111827]' : 'text-[#6b7280]'
                  }`}
                >
                  <span
                    className={`material-symbols-outlined text-[21px] leading-none mb-1 ${
                      active ? 'icon-filled text-[#111827]' : 'text-[#6b7280]'
                    }`}
                  >
                    {tab.icon}
                  </span>
                  <span className={`text-[10.5px] leading-none ${active ? 'font-bold' : 'font-medium'}`}>
                    {tab.label}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              className={`flex flex-col items-center justify-center py-1.5 min-h-[52px] rounded-xl active:scale-95 transition-all ${
                isMobileMenuOpen || isSecondaryView ? 'text-[#111827]' : 'text-[#6b7280]'
              }`}
            >
              <span
                className={`material-symbols-outlined text-[21px] leading-none mb-1 ${
                  isMobileMenuOpen || isSecondaryView ? 'icon-filled text-[#111827]' : 'text-[#6b7280]'
                }`}
              >
                apps
              </span>
              <span
                className={`text-[10.5px] leading-none ${
                  isMobileMenuOpen || isSecondaryView ? 'font-bold' : 'font-medium'
                }`}
              >
                Menu
              </span>
            </button>
          </div>
        </nav>
      </main>

      {/* Global Wizard Modal */}
      {showWizard && <NewContractModal isOpen={showWizard} onClose={closeWizard} />}
    </div >
  );
}

export default function App() {
  return (
    <PrivacyProvider>
      <PwaInstallProvider>
        <ToastProvider>
          <AppProvider>
            <PackageProvider>
              <AppContent />
            </PackageProvider>
          </AppProvider>
        </ToastProvider>
      </PwaInstallProvider>
    </PrivacyProvider>
  );
}