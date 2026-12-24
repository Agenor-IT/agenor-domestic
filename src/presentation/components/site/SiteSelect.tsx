import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

export interface SiteSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface SiteSelectProps {
  id?: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  options: SiteSelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
  size?: 'sm' | 'md';
}

interface MenuCoords {
  top: number;
  left: number;
  minWidth: number;
  maxHeight: number;
  openUp: boolean;
}

export const SiteSelect: React.FC<SiteSelectProps> = ({
  id,
  name,
  value,
  onChange,
  options,
  placeholder = 'Seleccionar…',
  ariaLabel,
  disabled = false,
  className = '',
  size = 'md',
}) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const selectedIndex = options.findIndex((o) => o.value === value);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  const updateCoords = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const gap = 4;
    const spaceBelow = window.innerHeight - rect.bottom - gap - 12;
    const spaceAbove = rect.top - gap - 12;
    const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(120, Math.min(280, openUp ? spaceAbove : spaceBelow));
    const maxWidth = window.innerWidth - 16;
    const minWidth = Math.min(rect.width, maxWidth);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - minWidth - 8));
    setCoords({
      top: openUp ? rect.top - gap : rect.bottom + gap,
      left,
      minWidth,
      maxHeight,
      openUp,
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updateCoords();
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
  }, [open, selectedIndex, updateCoords]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const handleScrollOrResize = () => updateCoords();
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleEscape);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleEscape);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [open, updateCoords]);

  const selectAt = (idx: number) => {
    const opt = options[idx];
    if (!opt || opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      setActiveIndex((prev) => {
        const next = prev + 1;
        return next >= options.length ? 0 : next;
      });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      setActiveIndex((prev) => {
        const next = prev - 1;
        return next < 0 ? options.length - 1 : next;
      });
    } else if ((e.key === 'Enter' || e.key === ' ') && open) {
      e.preventDefault();
      if (activeIndex >= 0) selectAt(activeIndex);
    } else if (e.key === 'Tab' && open) {
      setOpen(false);
    }
  };

  const heightClass = size === 'sm' ? 'h-8 text-xs' : 'h-9 text-sm';

  return (
    <>
      {name && <input type="hidden" name={name} value={value} />}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        onKeyDown={handleKeyDown}
        className={`inline-flex items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-left font-normal text-[var(--text)] transition-colors hover:border-[var(--muted)] focus:border-[var(--navy)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 min-w-0 ${heightClass} ${className}`}
      >
        <span className="truncate">{selectedOption ? selectedOption.label : placeholder}</span>
        <ChevronDown
          aria-hidden="true"
          className={`h-3.5 w-3.5 shrink-0 text-[var(--muted)] transition-transform duration-150 ${
            open ? 'rotate-180 text-[var(--text)]' : ''
          }`}
        />
      </button>

      {open &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label={ariaLabel}
            style={{
              position: 'fixed',
              top: coords.openUp ? undefined : coords.top,
              bottom: coords.openUp ? window.innerHeight - coords.top : undefined,
              left: coords.left,
              minWidth: coords.minWidth,
              maxWidth: 'min(92vw, 24rem)',
              maxHeight: coords.maxHeight,
              zIndex: 9999,
            }}
            className="overflow-y-auto rounded-lg border border-[var(--line)] bg-[var(--panel)] p-1 shadow-xl"
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isActive = idx === activeIndex;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => selectAt(idx)}
                  className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors sm:text-sm ${
                    isSelected
                      ? 'bg-[var(--nav-active,#26334e)] font-medium text-[var(--text)]'
                      : isActive
                      ? 'bg-[var(--panel-hover,rgba(148,163,184,0.12))] text-[var(--text)]'
                      : 'text-[var(--text)] hover:bg-[var(--panel-hover,rgba(148,163,184,0.12))]'
                  } disabled:cursor-not-allowed disabled:opacity-50`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && <Check aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-[var(--navy)]" />}
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </>
  );
};
