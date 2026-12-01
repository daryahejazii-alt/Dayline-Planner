import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal, PencilLine, Trash2 } from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';

export interface SwipeMoreAction {
  id: string;
  label: string;
  icon?: React.ReactNode;
  danger?: boolean;
  onSelect: () => void;
}

interface SwipeableActionRowProps {
  children: React.ReactNode;
  itemLabel: string;
  enabled?: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
  moreActions?: SwipeMoreAction[];
  onSwipeRight?: () => void;
  swipeRightLabel?: string;
  onLongPress?: () => void;
  className?: string;
  surfaceClassName?: string;
  testId?: string;
}

const SWIPE_EVENT = 'dayline:swipe-row-open';

export const SwipeableActionRow: React.FC<SwipeableActionRowProps> = ({
  children,
  itemLabel,
  enabled = true,
  onEdit,
  onDelete,
  moreActions = [],
  onSwipeRight,
  swipeRightLabel,
  onLongPress,
  className = '',
  surfaceClassName = 'bg-[var(--dl-surface)]',
  testId,
}) => {
  const { store } = useDayline();
  const isFa = store?.preferences.language === 'fa';
  const rowUid = useId();

  const hasEdit = Boolean(onEdit);
  const hasDelete = Boolean(onDelete);
  const hasMore = moreActions.length > 0;
  const actionCount = (hasEdit ? 1 : 0) + (hasDelete ? 1 : 0) + (hasMore ? 1 : 0);
  const trayWidth = actionCount * 58;

  const [offsetX, setOffsetX] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(null);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const moreBtnRef = useRef<HTMLButtonElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const winCleanupRef = useRef<(() => void) | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    baseOffset: number;
    currentOffset: number;
    lockedAxis: 'none' | 'x' | 'y';
    movedX: number;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    baseOffset: 0,
    currentOffset: 0,
    lockedAxis: 'none',
    movedX: 0,
  });
  const suppressClickRef = useRef(false);
  const longPressTimerRef = useRef<number | null>(null);

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const closeRow = () => {
    setIsOpen(false);
    setOffsetX(0);
    dragStateRef.current.currentOffset = 0;
    setMoreOpen(false);
  };

  useEffect(() => {
    return () => {
      clearLongPress();
      winCleanupRef.current?.();
    };
  }, []);

  useEffect(() => {
    const handleOtherOpen = (ev: Event) => {
      const custom = ev as CustomEvent<string>;
      if (custom.detail !== rowUid) {
        setIsOpen(false);
        setOffsetX(0);
        dragStateRef.current.currentOffset = 0;
        setMoreOpen(false);
      }
    };
    window.addEventListener(SWIPE_EVENT, handleOtherOpen);
    return () => window.removeEventListener(SWIPE_EVENT, handleOtherOpen);
  }, [rowUid]);

  useLayoutEffect(() => {
    if (!moreOpen || !moreBtnRef.current) {
      setMenuPos(null);
      return;
    }
    const updatePosition = () => {
      if (!moreBtnRef.current) return;
      const rect = moreBtnRef.current.getBoundingClientRect();
      const menuWidth = 192;
      const estimatedHeight = Math.min(300, Math.max(52, moreActions.length * 36 + 14));
      const left = Math.max(8, Math.min(window.innerWidth - menuWidth - 8, rect.right - menuWidth));
      const spaceBelow = window.innerHeight - rect.bottom;
      const top =
        spaceBelow >= estimatedHeight + 10 || rect.top < estimatedHeight + 10
          ? Math.min(window.innerHeight - estimatedHeight - 8, rect.bottom + 4)
          : Math.max(8, rect.top - estimatedHeight - 4);
      setMenuPos({ top, left });
    };
    updatePosition();
    const handleScrollOrResize = (ev: Event) => {
      if (ev.type === 'scroll' && moreMenuRef.current?.contains(ev.target as Node)) return;
      setMoreOpen(false);
    };
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [moreOpen, moreActions.length]);

  useEffect(() => {
    if (!isOpen && !moreOpen) return;
    const handleOutside = (ev: MouseEvent | TouchEvent) => {
      const target = ev.target as Node;
      if (rootRef.current?.contains(target) || moreMenuRef.current?.contains(target)) {
        return;
      }
      closeRow();
    };
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') closeRow();
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, moreOpen]);

  const moveDrag = (clientX: number, clientY: number) => {
    const st = dragStateRef.current;
    if (!st.active) return;

    const dx = clientX - st.startX;
    const dy = clientY - st.startY;

    if (st.lockedAxis === 'none') {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
        st.lockedAxis = 'y';
        st.active = false;
        clearLongPress();
        setIsDragging(false);
        return;
      }
      if (Math.abs(dx) > 10 && Math.abs(dx) >= Math.abs(dy)) {
        st.lockedAxis = 'x';
        clearLongPress();
        setIsDragging(true);
        suppressClickRef.current = true;
        window.dispatchEvent(new CustomEvent(SWIPE_EVENT, { detail: rowUid }));
      } else {
        return;
      }
    }

    if (st.lockedAxis === 'x') {
      st.movedX = dx;
      const raw = st.baseOffset + dx;
      const minBound = -(trayWidth + 24);
      const maxBound = onSwipeRight ? 96 : 12;
      const clamped = Math.max(minBound, Math.min(maxBound, raw));
      st.currentOffset = clamped;
      setOffsetX(clamped);
    }
  };

  const endDrag = () => {
    clearLongPress();
    const st = dragStateRef.current;
    if (!st.active) {
      setIsDragging(false);
      return;
    }
    st.active = false;
    setIsDragging(false);

    if (st.lockedAxis !== 'x') {
      return;
    }

    const finalOffset = st.currentOffset;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 120);

    if (finalOffset > 64 && onSwipeRight) {
      setIsOpen(false);
      setOffsetX(0);
      st.currentOffset = 0;
      setMoreOpen(false);
      onSwipeRight();
      return;
    }

    if (finalOffset <= -Math.min(44, trayWidth * 0.35)) {
      setIsOpen(true);
      setOffsetX(-trayWidth);
      st.currentOffset = -trayWidth;
      window.dispatchEvent(new CustomEvent(SWIPE_EVENT, { detail: rowUid }));
    } else {
      closeRow();
    }
  };

  const startDrag = (clientX: number, clientY: number, pointerId: number | null, targetEl: HTMLElement) => {
    clearLongPress();
    if (!enabled || actionCount === 0) return;
    if (targetEl.closest('input,select,textarea')) return;

    const base = isOpen ? -trayWidth : 0;
    dragStateRef.current = {
      active: true,
      pointerId,
      startX: clientX,
      startY: clientY,
      baseOffset: base,
      currentOffset: base,
      lockedAxis: 'none',
      movedX: 0,
    };

    winCleanupRef.current?.();
    if (pointerId !== null) {
      const onWinMove = (ev: PointerEvent) => {
        if (ev.pointerId === pointerId) moveDrag(ev.clientX, ev.clientY);
      };
      const cleanup = () => {
        window.removeEventListener('pointermove', onWinMove);
        window.removeEventListener('pointerup', onWinUp);
        window.removeEventListener('pointercancel', onWinUp);
        if (winCleanupRef.current === cleanup) winCleanupRef.current = null;
      };
      const onWinUp = (ev: PointerEvent) => {
        if (ev.pointerId === pointerId) {
          cleanup();
          endDrag();
        }
      };
      winCleanupRef.current = cleanup;
      window.addEventListener('pointermove', onWinMove);
      window.addEventListener('pointerup', onWinUp);
      window.addEventListener('pointercancel', onWinUp);
    }

    if (onLongPress && !targetEl.closest('button,input,select,textarea,a')) {
      longPressTimerRef.current = window.setTimeout(() => {
        if (Math.abs(dragStateRef.current.movedX) < 8) {
          suppressClickRef.current = true;
          onLongPress();
        }
      }, 480);
    }
  };

  if (!enabled || actionCount === 0) {
    return (
      <div ref={rootRef} data-testid={testId} className={`relative ${className}`}>
        {children}
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      data-testid={testId}
      data-swipe-open={isOpen ? 'true' : 'false'}
      className={`relative select-none ${className}`}
      onClickCapture={(e) => {
        if (suppressClickRef.current) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      {/* Overflow-clipped when sliding/open; visible at rest so inner menus never clip */}
      <div className={`relative rounded-xl ${isOpen || isDragging || offsetX !== 0 ? 'overflow-hidden' : ''}`}>
        {/* Optional left-edge right-swipe indicator */}
        {onSwipeRight && offsetX > 12 && (
          <div
            aria-hidden="true"
            className="absolute inset-y-0 left-0 flex items-center px-3 bg-[var(--dl-success)] text-white text-[11px] font-semibold"
            style={{ width: Math.min(offsetX + 16, 112) }}
          >
            <span className="truncate">{swipeRightLabel || (isFa ? 'انجام' : 'Done')}</span>
          </div>
        )}

        {/* Revealed Right-Edge Action Tray (shown when swiped left) */}
        <div
          dir="ltr"
          aria-hidden={!isOpen && offsetX >= -4}
          className={`absolute inset-y-0 right-0 flex items-stretch transition-opacity ${
            isOpen || offsetX < -4 ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
          style={{ width: `${trayWidth}px` }}
        >
          {hasEdit && (
            <button
              type="button"
              tabIndex={isOpen ? 0 : -1}
              data-testid={testId ? `${testId}-swipe-edit` : undefined}
              onClick={(e) => {
                e.stopPropagation();
                closeRow();
                onEdit?.();
              }}
              aria-label={isFa ? `ویرایش ${itemLabel}` : `Edit ${itemLabel}`}
              className="flex-1 flex flex-col items-center justify-center gap-0.5 bg-[var(--dl-primary-hover)] text-white px-1.5 text-[10px] font-semibold hover:opacity-95"
            >
              <PencilLine className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{isFa ? 'ویرایش' : 'Edit'}</span>
            </button>
          )}
          {hasDelete && (
            <button
              type="button"
              tabIndex={isOpen ? 0 : -1}
              data-testid={testId ? `${testId}-swipe-delete` : undefined}
              onClick={(e) => {
                e.stopPropagation();
                closeRow();
                onDelete?.();
              }}
              aria-label={isFa ? `حذف ${itemLabel}` : `Delete ${itemLabel}`}
              className="flex-1 flex flex-col items-center justify-center gap-0.5 bg-[var(--dl-danger)] text-white px-1.5 text-[10px] font-semibold hover:opacity-95"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{isFa ? 'حذف' : 'Delete'}</span>
            </button>
          )}
          {hasMore && (
            <button
              ref={moreBtnRef}
              type="button"
              tabIndex={isOpen ? 0 : -1}
              data-testid={testId ? `${testId}-swipe-more` : undefined}
              aria-haspopup="menu"
              aria-expanded={moreOpen}
              onClick={(e) => {
                e.stopPropagation();
                setMoreOpen((v) => !v);
              }}
              aria-label={isFa ? `گزینه‌های بیشتر برای ${itemLabel}` : `More actions for ${itemLabel}`}
              className="flex-1 flex flex-col items-center justify-center gap-0.5 bg-[var(--dl-surface-muted)] text-[var(--dl-ink)] border-s border-[var(--dl-border)] px-1.5 text-[10px] font-semibold hover:bg-[var(--dl-primary-soft)]"
            >
              <MoreHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{isFa ? 'بیشتر' : 'More'}</span>
            </button>
          )}
        </div>

        {/* Foreground Sliding Content */}
        <div
          onPointerDown={(e) => {
            if (e.button !== 0 || e.pointerType === 'touch') return;
            startDrag(e.clientX, e.clientY, e.pointerId, e.target as HTMLElement);
          }}
          onTouchStart={(e) => {
            if (e.touches.length !== 1) return;
            startDrag(e.touches[0].clientX, e.touches[0].clientY, null, e.target as HTMLElement);
          }}
          onTouchMove={(e) => {
            if (e.touches.length !== 1) return;
            moveDrag(e.touches[0].clientX, e.touches[0].clientY);
          }}
          onTouchEnd={() => {
            endDrag();
          }}
          onTouchCancel={() => {
            endDrag();
          }}
          onClickCapture={(e) => {
            if (isOpen && !(e.target as HTMLElement).closest('[data-swipe-keep]')) {
              e.preventDefault();
              e.stopPropagation();
              closeRow();
            }
          }}
          style={{
            transform: offsetX !== 0 ? `translateX(${offsetX}px)` : undefined,
            touchAction: 'pan-y',
          }}
          className={`relative z-10 rounded-xl ${surfaceClassName} ${
            isDragging ? '' : 'transition-transform duration-200 ease-out'
          }`}
        >
          {children}
        </div>
      </div>

      {/* Unclipped Portaled More (...) Dropdown Menu */}
      {moreOpen &&
        hasMore &&
        menuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={moreMenuRef}
            role="menu"
            data-testid={testId ? `${testId}-swipe-more-menu` : undefined}
            style={{ top: menuPos.top, left: menuPos.left }}
            className="fixed z-[80] w-48 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-1.5 shadow-xl space-y-0.5 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            {moreActions.map((act) => (
              <button
                key={act.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  closeRow();
                  act.onSelect();
                }}
                className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start transition-colors ${
                  act.danger
                    ? 'text-[var(--dl-danger)] hover:bg-[#FDF5F2] dark:hover:bg-[#33201C]'
                    : 'text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]'
                }`}
              >
                {act.icon && <span className="shrink-0">{act.icon}</span>}
                <span className="truncate">{act.label}</span>
              </button>
            ))}
          </div>,
          document.body
        )}
    </div>
  );
};
