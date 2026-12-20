import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface ViewportPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  triggerRef: React.RefObject<HTMLElement | null>;
  preferredAlign?: 'left' | 'right';
  width?: number;
  children: React.ReactNode;
}

/**
 * Viewport-Clamped Fixed Popover:
 * Computes screen-safe fixed coordinates from the trigger element and clamps
 * strictly within [12px, window.innerWidth - width - 12px] so dropdowns stay
 * inside the browser viewport regardless of button position or screen width.
 */
export const ViewportPopover: React.FC<ViewportPopoverProps> = ({
  isOpen,
  onClose,
  triggerRef,
  preferredAlign = 'right',
  width = 272,
  children,
}) => {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{ top: number; left: number; maxWidth: number }>({
    top: 48,
    left: 12,
    maxWidth: width,
  });

  const recomputePosition = useCallback(() => {
    if (typeof window === 'undefined' || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const vw = window.innerWidth || 360;
    const margin = 12;
    const effectiveWidth = Math.min(width, Math.max(200, vw - margin * 2));

    let desiredLeft =
      preferredAlign === 'left' ? rect.left : rect.right - effectiveWidth;
    desiredLeft = Math.max(margin, Math.min(vw - effectiveWidth - margin, desiredLeft));

    const desiredTop = Math.max(margin, Math.min((window.innerHeight || 700) - 80, rect.bottom + 6));
    setCoords({
      top: Math.round(desiredTop),
      left: Math.round(desiredLeft),
      maxWidth: effectiveWidth,
    });
  }, [preferredAlign, triggerRef, width]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    recomputePosition();
  }, [isOpen, recomputePosition]);

  useEffect(() => {
    if (!isOpen) return;
    const onResizeOrScroll = () => recomputePosition();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (menuRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      onClose();
    };

    window.addEventListener('resize', onResizeOrScroll);
    window.addEventListener('scroll', onResizeOrScroll, true);
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('resize', onResizeOrScroll);
      window.removeEventListener('scroll', onResizeOrScroll, true);
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [isOpen, onClose, recomputePosition, triggerRef]);

  if (!isOpen) return null;

  return (
    <div
      ref={menuRef}
      role="dialog"
      onClick={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        top: coords.top,
        left: coords.left,
        width: coords.maxWidth,
        maxHeight: 'calc(100dvh - 72px)',
        overflowY: 'auto',
        background: 'var(--anvaya-surface)',
        color: 'var(--anvaya-ink)',
        border: '1px solid var(--anvaya-border)',
        borderRadius: 11,
        padding: 8,
        boxShadow: '0 16px 38px rgba(0, 0, 0, 0.24)',
        zIndex: 1200,
        display: 'grid',
        gap: 4,
      }}
    >
      {children}
    </div>
  );
};
