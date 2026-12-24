import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Info } from 'lucide-react';

interface InfoTooltipProps {
  title: string;
  body: React.ReactNode;
  className?: string;
}

/**
 * Compact portal-rendered hover/tap explanation icon that never gets clipped
 * by cards or scroll containers and works cleanly on desktop & mobile touch.
 */
export const InfoTooltip: React.FC<InfoTooltipProps> = ({ title, body, className = '' }) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const scheduleClose = () => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => setOpen(false), 120);
  };

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popEl = popoverRef.current;
    const popWidth = popEl ? popEl.offsetWidth : 280;
    const popHeight = popEl ? popEl.offsetHeight : 110;
    const margin = 12;

    const spaceBelow = window.innerHeight - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const top =
      spaceBelow >= popHeight || spaceBelow >= spaceAbove
        ? Math.min(window.innerHeight - popHeight - margin, rect.bottom + 8)
        : Math.max(margin, rect.top - popHeight - 8);

    const idealLeft = rect.left + rect.width / 2 - popWidth / 2;
    const left = Math.max(margin, Math.min(window.innerWidth - popWidth - margin, idealLeft));

    setCoords({ top, left });
  };

  useLayoutEffect(() => {
    if (open) {
      updatePosition();
      const raf = window.requestAnimationFrame(updatePosition);
      return () => window.cancelAnimationFrame(raf);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        popoverRef.current &&
        !popoverRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleScroll = () => updatePosition();

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleKey);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleScroll);

    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleScroll);
    };
  }, [open]);

  useEffect(() => () => clearCloseTimer(), []);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={`About ${title}`}
        onMouseEnter={() => {
          clearCloseTimer();
          setOpen(true);
        }}
        onMouseLeave={scheduleClose}
        onFocus={() => {
          clearCloseTimer();
          setOpen(true);
        }}
        onBlur={scheduleClose}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          clearCloseTimer();
          setOpen((prev) => !prev);
        }}
        className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[#98A2B3] hover:text-[#0F5A4B] hover:bg-[#EFF8F6] focus:outline-none focus:ring-2 focus:ring-[#0F5A4B]/25 transition-colors cursor-pointer shrink-0 align-middle ${className}`}
      >
        <Info className="h-3.5 w-3.5" />
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            role="tooltip"
            onMouseEnter={clearCloseTimer}
            onMouseLeave={scheduleClose}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: 'min(290px, calc(100vw - 24px))',
            }}
            className="z-[110] rounded-xl border border-[#D0D5DD] bg-[#101828] px-3.5 py-2.5 text-left text-xs leading-relaxed text-[#F2F4F7] shadow-xl"
          >
            <div className="font-semibold text-white mb-1">{title}</div>
            <div className="text-[#D0D5DD]">{body}</div>
          </div>,
          document.body
        )}
    </>
  );
};
