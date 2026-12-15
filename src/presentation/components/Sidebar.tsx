import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  TrendingUp,
  History,
  Calculator,
  GitCompareArrows,
  BookOpen,
  ChevronDown,
  Receipt,
  Sun,
  Moon,
  Wallet,
  Building2,
  X,
  LogOut,
  Landmark,
  Users,
  Mic,
  Maximize,
  Minimize,
  PlusCircle,
  Camera,
  SlidersHorizontal,
  LucideIcon,
} from 'lucide-react';
import { DIARIO_BOOKS } from '../../application/site/SiteAnalyticsSelectors';

interface SidebarProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  userEmail: string;
  onSignOut: () => void;
  onOpenVoice: () => void;
  voiceActive: boolean;
  voiceVisible: boolean;
  onNewTransaction?: () => void;
  onOpenReceipt?: () => void;
}

export interface NavigationItem {
  id: string;
  label: string;
  icon: LucideIcon;
}

export const NAVIGATION_ITEMS: NavigationItem[] = [
  { id: 'resumen', label: 'Resumen', icon: LayoutDashboard },
  { id: 'flujo', label: 'Flujo de caja', icon: TrendingUp },
  { id: 'historico', label: 'Histórico', icon: History },
  { id: 'presupuesto', label: 'Presupuesto', icon: Calculator },
  { id: 'presupuesto-vs-historico', label: 'Presupuesto vs. Histórico', icon: GitCompareArrows },
];

const DOMESTIC_MANAGEMENT_ITEMS: NavigationItem[] = [
  { id: 'billetera', label: 'Billetera & Diario', icon: Wallet },
  { id: 'planificador', label: 'Tarjetas & Cuotas', icon: Receipt },
  { id: 'deudas', label: 'Deudas', icon: Landmark },
  { id: 'acreedores', label: 'Acreedores', icon: Users },
  { id: 'patrimonio', label: 'Patrimonio & Consumo', icon: Building2 },
];

const ADVANCED_ACCOUNTING_ITEMS: NavigationItem[] = [
  { id: 'contable', label: 'Contabilidad RT 6', icon: SlidersHorizontal },
  { id: 'parametros', label: 'Parámetros & USD', icon: Calculator },
];

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onTabChange,
  darkMode,
  onToggleDarkMode,
  mobileOpen = false,
  onCloseMobile,
  userEmail,
  onSignOut,
  onOpenVoice,
  voiceActive,
  voiceVisible,
  onNewTransaction,
  onOpenReceipt,
}) => {
  const [collapsedDesktop, setCollapsedDesktop] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState('');
  const fullscreenAvailable = typeof document !== 'undefined' && document.fullscreenEnabled;
  const fullscreenLabel = fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa';
  const FullscreenIcon = fullscreen ? Minimize : Maximize;
  const collapsed = collapsedDesktop && !mobileOpen;

  const isDiarioActive = currentTab.startsWith('diario/');
  const isDomesticActive = DOMESTIC_MANAGEMENT_ITEMS.some((i) => i.id === currentTab);
  const isAdvancedActive = ADVANCED_ACCOUNTING_ITEMS.some((i) => i.id === currentTab);

  useEffect(() => {
    if (!fullscreenAvailable) return;
    const syncFullscreen = () => {
      setFullscreen(Boolean(document.fullscreenElement));
      setFullscreenError('');
    };
    syncFullscreen();
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, [fullscreenAvailable]);

  const toggleFullscreen = async () => {
    setFullscreenError('');
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
      onCloseMobile?.();
    } catch {
      setFullscreenError('No se pudo cambiar el modo de pantalla. Intentá de nuevo.');
    }
  };

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile?.();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileOpen, onCloseMobile]);

  const handleNavigate = (tabId: string) => {
    onTabChange(tabId);
    onCloseMobile?.();
  };

  return (
    <>
      <div
        onClick={onCloseMobile}
        aria-hidden="true"
        className={`fixed inset-0 z-40 bg-black/60 backdrop-blur-[1px] transition-opacity duration-200 lg:hidden ${
          mobileOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />
      <aside
        aria-label="Menú principal"
        className={`bg-[#14171c] text-[#f3f4f7] flex flex-col justify-between transition-all duration-200 h-[100dvh] z-50 border-r border-[#353a45] select-none
          fixed inset-y-0 left-0 w-[16.5rem] max-w-[85vw] p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]
          ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}
          lg:sticky lg:top-0 lg:translate-x-0 lg:max-w-none lg:py-3.5 ${
          collapsed ? 'lg:w-16 lg:px-2' : 'lg:w-[228px] lg:px-3'
        }`}
      >
        <div className="flex flex-col flex-1 min-h-0">
          <div className="pb-3.5 border-b border-[#353a45] mb-3 shrink-0 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (mobileOpen) return;
                setCollapsedDesktop((prev) => !prev);
              }}
              className="flex-1 min-w-0 flex items-center gap-2.5 p-1.5 hover:bg-[#20252f] rounded-xl transition-colors cursor-pointer group text-left outline-none"
              title={collapsed ? 'Expandir menú' : 'Colapsar menú'}
              aria-label={collapsed ? 'Expandir menú' : 'Colapsar menú'}
            >
              <div className="bg-[#1b2437] border border-[#3b507a] text-[#a2baff] p-2 rounded-lg shrink-0 flex items-center justify-center">
                <Wallet className="w-4 h-4" />
              </div>
              {!collapsed && (
                <div className="truncate">
                  <p className="text-sm font-semibold text-[#f3f4f7] tracking-tight leading-tight truncate">
                    Mis finanzas
                  </p>
                  <p className="text-[11px] text-[#adb4c4] truncate">Agenor Domestic</p>
                </div>
              )}
            </button>
            <button
              type="button"
              onClick={onCloseMobile}
              className="lg:hidden shrink-0 p-2 rounded-lg text-[#adb4c4] hover:text-white hover:bg-[#20252f]"
              aria-label="Cerrar menú"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto pr-0.5 space-y-4">
            {/* Acciones rápidas de carga */}
            {(onNewTransaction || onOpenReceipt) && (
              <div className={`grid gap-1.5 ${collapsed ? 'grid-cols-1' : 'grid-cols-2'}`}>
                {onNewTransaction && (
                  <button
                    type="button"
                    onClick={() => { onCloseMobile?.(); onNewTransaction(); }}
                    title="Nuevo movimiento"
                    className={`flex items-center justify-center gap-1.5 rounded-lg border border-[#3b507a] bg-[#1b2437] px-2.5 py-2 text-xs font-medium text-[#a2baff] hover:bg-[#26334e] transition-colors`}
                  >
                    <PlusCircle className="h-3.5 w-3.5 shrink-0" />
                    {!collapsed && <span>Nuevo</span>}
                  </button>
                )}
                {onOpenReceipt && (
                  <button
                    type="button"
                    onClick={() => { onCloseMobile?.(); onOpenReceipt(); }}
                    title="Capturar ticket"
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-[#353a45] bg-[#191c22] px-2.5 py-2 text-xs font-medium text-[#f3f4f7] hover:bg-[#20252f] transition-colors"
                  >
                    <Camera className="h-3.5 w-3.5 shrink-0" />
                    {!collapsed && <span>Ticket</span>}
                  </button>
                )}
              </div>
            )}

            {/* Menú principal */}
            <nav className="space-y-1">
              {!collapsed && (
                <span className="text-[10px] font-semibold text-[#adb4c4] uppercase tracking-wider px-2.5 block mb-1">
                  Menú principal
                </span>
              )}
              {NAVIGATION_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = currentTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                      isActive
                        ? 'bg-[#26334e] text-[#f3f4f7] border border-[#3b507a]'
                        : 'text-[#adb4c4] hover:text-[#f3f4f7] hover:bg-[#20252f] border border-transparent'
                    } ${collapsed ? 'justify-center px-0' : ''}`}
                    title={collapsed ? item.label : undefined}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </nav>

            {/* Grupo colapsable Diario */}
            {!collapsed ? (
              <details open={isDiarioActive} className="group">
                <summary
                  className={`flex cursor-pointer list-none items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors ${
                    isDiarioActive
                      ? 'bg-[#20252f] text-[#f3f4f7]'
                      : 'text-[#adb4c4] hover:bg-[#20252f] hover:text-[#f3f4f7]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <BookOpen className="h-4 w-4 shrink-0" />
                    <span>Diario</span>
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
                </summary>
                <div className="mt-1 space-y-0.5 pl-4 border-l border-[#353a45] ml-4">
                  {DIARIO_BOOKS.map((book) => {
                    const route = `diario/${book.id}`;
                    const active = currentTab === route;
                    return (
                      <button
                        key={book.id}
                        type="button"
                        onClick={() => handleNavigate(route)}
                        className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs transition-colors ${
                          active
                            ? 'bg-[#26334e] text-[#f3f4f7] font-medium'
                            : 'text-[#adb4c4] hover:text-[#f3f4f7] hover:bg-[#20252f]'
                        }`}
                      >
                        {book.label}
                      </button>
                    );
                  })}
                </div>
              </details>
            ) : (
              <button
                type="button"
                onClick={() => handleNavigate('diario/caja')}
                title="Diario"
                className={`w-full flex items-center justify-center py-2 rounded-lg transition-colors ${
                  isDiarioActive ? 'bg-[#26334e] text-[#f3f4f7]' : 'text-[#adb4c4] hover:bg-[#20252f] hover:text-[#f3f4f7]'
                }`}
              >
                <BookOpen className="w-4 h-4" />
              </button>
            )}

            {/* Gestión operativa Domestic */}
            {!collapsed && (
              <details open={isDomesticActive} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between rounded-lg px-2.5 py-2 text-[12px] font-medium text-[#adb4c4] hover:bg-[#20252f] hover:text-[#f3f4f7]">
                  <span>Gestión del hogar</span>
                  <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
                </summary>
                <div className="mt-1 space-y-0.5">
                  {DOMESTIC_MANAGEMENT_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const active = currentTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNavigate(item.id)}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                          active
                            ? 'bg-[#26334e] text-[#f3f4f7] font-medium'
                            : 'text-[#adb4c4] hover:text-[#f3f4f7] hover:bg-[#20252f]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </details>
            )}

            {/* Contabilidad normativa y parámetros avanzados */}
            {!collapsed && (
              <details open={isAdvancedActive} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between rounded-lg px-2.5 py-2 text-[12px] font-medium text-[#adb4c4] hover:bg-[#20252f] hover:text-[#f3f4f7]">
                  <span>Avanzado / Contabilidad</span>
                  <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
                </summary>
                <div className="mt-1 space-y-0.5">
                  {ADVANCED_ACCOUNTING_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const active = currentTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNavigate(item.id)}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                          active
                            ? 'bg-[#26334e] text-[#f3f4f7] font-medium'
                            : 'text-[#adb4c4] hover:text-[#f3f4f7] hover:bg-[#20252f]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </details>
            )}

            <button
              type="button"
              data-voice-ignore
              onClick={() => { onCloseMobile?.(); onOpenVoice(); }}
              aria-label="Abrir asistente por voz"
              aria-pressed={voiceActive}
              aria-expanded={voiceVisible}
              aria-controls="domestic-voice-panel"
              title={collapsed ? 'Voz' : undefined}
              className={`hidden w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors ${mobileOpen ? 'md:flex' : 'lg:flex'} ${collapsed ? 'justify-center px-0' : ''} ${voiceVisible ? 'bg-[#26334e] text-[#a2baff]' : 'text-[#adb4c4] hover:bg-[#20252f] hover:text-[#f3f4f7]'}`}
            >
              <Mic className={`h-4 w-4 shrink-0 ${voiceActive ? 'animate-pulse' : ''}`} aria-hidden="true" />
              {!collapsed && <span>Asistente de voz</span>}
            </button>
          </div>
        </div>

        <div className="pt-3 border-t border-[#353a45] shrink-0 space-y-1.5">
          {!collapsed && (
            <p className="truncate px-2.5 text-[11px] text-[#adb4c4]" title={userEmail}>
              {userEmail}
            </p>
          )}
          {fullscreenAvailable && (
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              aria-label={fullscreenLabel}
              title={fullscreenLabel}
              className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#adb4c4] transition-colors hover:bg-[#20252f] hover:text-[#f3f4f7] ${collapsed ? 'justify-center px-0' : ''}`}
            >
              <FullscreenIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {!collapsed && <span>{fullscreenLabel}</span>}
            </button>
          )}
          {fullscreenError && (
            <p role="alert" className={collapsed ? 'sr-only' : 'px-2.5 text-xs text-rose-300'}>
              {fullscreenError}
            </p>
          )}
          {!collapsed && (
            <button
              type="button"
              onClick={onToggleDarkMode}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 text-[#adb4c4] hover:text-[#f3f4f7] hover:bg-[#20252f] rounded-lg text-xs font-medium transition-colors"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5 text-[#f1c27b]" /> : <Moon className="w-3.5 h-3.5 text-[#a2baff]" />}
              <span>{darkMode ? 'Modo claro' : 'Modo oscuro'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onSignOut}
            aria-label="Cerrar sesión"
            title={collapsed ? 'Cerrar sesión' : undefined}
            className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#adb4c4] transition-colors hover:bg-[#20252f] hover:text-[#f3f4f7] ${collapsed ? 'justify-center px-0' : ''}`}
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {!collapsed && <span>Cerrar sesión</span>}
          </button>
        </div>
      </aside>
    </>
  );
};
