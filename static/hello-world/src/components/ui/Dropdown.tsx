import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { t } from '../../i18n';
import { cn } from '../../utils/cn';
import { IconButton } from './Button';

export type DropdownItem = {
  label: string;
  icon?: LucideIcon;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
  separatorBefore?: boolean;
};

type DropdownProps = {
  items: DropdownItem[];
  label?: string;
  icon?: LucideIcon;
  align?: 'left' | 'right';
  buttonClassName?: string;
};

const MENU_WIDTH = 208;

/**
 * Row action menu.
 *
 * The menu renders in a portal with fixed positioning so it is never clipped by
 * a table's horizontal scroll container. It flips upward when there is not
 * enough space below the trigger.
 */
export function Dropdown({
  items,
  label = 'Open actions menu',
  icon: Icon = MoreHorizontal,
  align = 'right',
  buttonClassName,
}: DropdownProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const openMenu = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const estimatedHeight = Math.min(items.length * 36 + 16, 320);
    const spaceBelow = window.innerHeight - rect.bottom;
    const top =
      spaceBelow < estimatedHeight + 12 ? Math.max(8, rect.top - estimatedHeight - 6) : rect.bottom + 6;
    const left =
      align === 'right'
        ? Math.max(8, Math.min(rect.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - 8))
        : Math.max(8, Math.min(rect.left, window.innerWidth - MENU_WIDTH - 8));
    setPosition({ top, left });
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const close = () => setOpen(false);

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [open]);

  return (
    <span ref={triggerRef} className="inline-flex">
      <IconButton
        label={label}
        icon={Icon}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openMenu())}
        className={buttonClassName}
      />
      {open && position
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              aria-label={t(label)}
              style={{ top: position.top, left: position.left, width: MENU_WIDTH }}
              className="fixed z-[55] max-h-80 overflow-y-auto rounded-lg border border-line bg-surface p-1 shadow-pop animate-fade-in"
            >
              {items.map((item, index) => {
                const ItemIcon = item.icon;
                return (
                  <div key={`${item.label}-${index}`}>
                    {item.separatorBefore ? <div className="my-1 border-t border-line" /> : null}
                    <button
                      type="button"
                      role="menuitem"
                      disabled={item.disabled}
                      onClick={() => {
                        setOpen(false);
                        item.onSelect();
                      }}
                      className={cn(
                        'flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs font-medium transition-colors',
                        item.danger
                          ? 'text-danger hover:bg-danger-soft'
                          : 'text-ink hover:bg-raised',
                        item.disabled && 'cursor-not-allowed opacity-50',
                      )}
                    >
                      {ItemIcon ? <ItemIcon size={14} aria-hidden="true" /> : null}
                      {t(item.label)}
                    </button>
                  </div>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </span>
  );
}
