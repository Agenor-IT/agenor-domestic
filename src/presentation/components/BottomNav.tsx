import React from 'react';
import { Camera, LayoutDashboard, Menu, Mic, PlusCircle } from 'lucide-react';

interface BottomNavProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
  onNewAdjustment: () => void;
  onNewTransaction?: () => void;
  onOpenVoice: () => void;
  voiceActive: boolean;
  voiceVisible: boolean;
  onOpenCamera: () => void;
  onOpenMore: () => void;
  moreOpen: boolean;
}

export const BottomNav: React.FC<BottomNavProps> = ({ currentTab, onTabChange, onNewAdjustment, onNewTransaction, onOpenVoice, voiceActive, voiceVisible, onOpenCamera, onOpenMore, moreOpen }) => {
  const isHome = currentTab === 'resumen' || currentTab === 'dashboard';
  const isMoreActive = moreOpen || !isHome;

  return (
    <nav
      aria-label="Navegación móvil principal"
      className="lg:hidden fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 md:grid-cols-4 h-[calc(4.5rem+env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)] border-t border-[#1E293B] bg-[#0B1329]/95 px-1 text-white shadow-[0_-2px_16px_rgba(0,0,0,0.18)] backdrop-blur-xl"
    >
      <button
        type="button"
        onClick={() => onTabChange('resumen')}
        aria-current={isHome ? 'page' : undefined}
        className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-0.5 text-[10px] font-semibold leading-tight transition-colors ${
          isHome ? 'bg-[#0088FF]/20 text-[#38BDF8]' : 'text-[#94A3B8] hover:text-white'
        }`}
      >
        <LayoutDashboard className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span>Inicio</span>
      </button>

      <button
        type="button"
        onClick={onNewTransaction || onNewAdjustment}
        aria-label="Nuevo movimiento"
        className="flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-0.5 text-[10px] font-semibold leading-tight text-[#94A3B8] transition-colors hover:text-white"
      >
        <PlusCircle className="h-5 w-5 shrink-0 text-[#0088FF]" aria-hidden="true" />
        <span>+ Nuevo</span>
      </button>

      <button
        type="button"
        onClick={onOpenVoice}
        aria-label="Abrir asistente por voz"
        aria-pressed={voiceActive}
        aria-expanded={voiceVisible}
        aria-controls="domestic-voice-panel"
        className="relative -top-3 flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 text-[10px] font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] md:hidden"
      >
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl border-4 border-[#0B1329] bg-[#0088FF] shadow-lg shadow-blue-500/30">
          <Mic className={`h-6 w-6 ${voiceActive ? 'animate-pulse' : ''}`} aria-hidden="true" />
        </span>
        <span className="max-w-full truncate">Voz</span>
      </button>

      <button
        type="button"
        onClick={onOpenCamera}
        aria-label="Fotografiar comprobante"
        className="flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-0.5 text-[10px] font-semibold leading-tight text-[#94A3B8] transition-colors hover:text-white"
      >
        <Camera className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span className="max-w-full truncate">Cámara</span>
      </button>

      <button
        type="button"
        onClick={onOpenMore}
        aria-label="Abrir todas las secciones"
        aria-expanded={moreOpen}
        className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-0.5 text-[10px] font-semibold leading-tight transition-colors ${
          isMoreActive ? 'bg-[#0088FF]/20 text-[#38BDF8]' : 'text-[#94A3B8] hover:text-white'
        }`}
      >
        <Menu className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span>Más</span>
      </button>
    </nav>
  );
};
