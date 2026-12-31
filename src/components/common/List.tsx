import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { ArrowUpRight, ChevronRight } from 'lucide-react';
import { useId } from 'react';
import { Link } from 'react-router-dom';

/**
 * The rows of the menu and of settings. One row does one thing: opens something,
 * shows a value, or holds one control.
 */

interface ListRowProps {
  /** A control at the end of the row, which then does nothing itself. */
  children?: ReactNode;
  disabled?: boolean;
  /** Address outside the app; opens in a new tab. */
  href?: string;
  icon?: LucideIcon | ReactNode;
  label: string;
  onClick?: () => void;
  /** Second line, only where the label alone would leave a question. */
  sub?: string;
  /** Address inside the app. */
  to?: string;
  tone?: 'danger';
  /** Replaces the mark at the end that tells where the row leads. */
  trailing?: ReactNode;
  value?: ReactNode;
}

interface SegmentedProps<T extends string> {
  label: string;
  onChange: (value: T) => void;
  /** `name` is for a screen reader, where the text is an abbreviation. */
  options: readonly { name?: string; text: string; value: T }[];
  value: T;
}

interface SwitchRowProps {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: (checked: boolean) => void;
  /** Second line, for what went wrong. */
  sub?: string;
}

const ROW =
  'flex w-full items-center gap-3 px-4 py-1.5 text-left not-first:shadow-[inset_0_1px_0_var(--color-base-300)]';
const PRESSABLE =
  'cursor-pointer transition-colors hover:bg-base-200 active:bg-base-200 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary focus-visible:rounded-2xl';

export function ListGroup({ children, label }: { children: ReactNode; label?: string }) {
  const id = useId();
  return (
    <section aria-labelledby={label ? id : undefined}>
      {label && (
        <h2 className="mb-2 ml-4 text-[13px] font-semibold text-quiet" id={id}>
          {label}
        </h2>
      )}
      <div className="overflow-hidden rounded-2xl border border-base-300 bg-base-100">
        {children}
      </div>
    </section>
  );
}

export function ListRow({
  children,
  disabled,
  href,
  icon,
  label,
  onClick,
  sub,
  to,
  tone,
  trailing,
  value,
}: ListRowProps) {
  const content = (
    <>
      {icon && <span className="shrink-0 text-quiet">{renderIcon(icon)}</span>}
      <span className="min-w-0 flex-1 leading-snug">
        <span className={`block text-base font-medium ${tone === 'danger' ? 'text-error' : ''}`}>
          {label}
        </span>
        {sub && <span className="block text-sm text-quiet">{sub}</span>}
      </span>
      {value !== undefined && (
        <span className="shrink-0 text-sm tabular-nums text-quiet">{value}</span>
      )}
      {children}
      {trailing !== undefined ? (
        trailing
      ) : href ? (
        <ArrowUpRight aria-hidden className="h-[18px] w-[18px] shrink-0 text-quiet" />
      ) : (
        to && <RowChevron />
      )}
    </>
  );
  const row = `${ROW} ${sub ? 'min-h-16' : 'min-h-[52px]'}`;

  if (to) {
    return (
      <Link className={`${row} ${PRESSABLE}`} onClick={onClick} to={to}>
        {content}
      </Link>
    );
  }
  if (href) {
    const external = href.startsWith('http');
    return (
      <a
        className={`${row} ${PRESSABLE}`}
        href={href}
        onClick={onClick}
        rel={external ? 'noopener noreferrer' : undefined}
        target={external ? '_blank' : undefined}
      >
        {content}
      </a>
    );
  }
  if (onClick) {
    return (
      <button
        className={`${row} ${disabled ? 'opacity-50' : PRESSABLE}`}
        disabled={disabled}
        onClick={onClick}
        type="button"
      >
        {content}
      </button>
    );
  }
  return <div className={row}>{content}</div>;
}

/** Leads on inside the app; a row with `to` has it already. */
export function RowChevron() {
  return <ChevronRight aria-hidden className="h-[18px] w-[18px] shrink-0 text-quiet" />;
}

export function Segmented<T extends string>({
  label,
  onChange,
  options,
  value,
}: SegmentedProps<T>) {
  return (
    <span
      aria-label={label}
      className="flex shrink-0 gap-0.5 rounded-xl bg-base-200 p-[3px]"
      role="group"
    >
      {options.map((option) => (
        <button
          aria-label={option.name}
          aria-pressed={option.value === value}
          className="h-[38px] min-w-11 cursor-pointer rounded-[9px] px-3 text-sm font-semibold text-quiet transition-colors hover:text-base-content focus-visible:outline-2 focus-visible:outline-primary aria-pressed:bg-base-100 aria-pressed:text-base-content aria-pressed:shadow-[0_1px_2px_rgb(0_0_0/.18)] dark:aria-pressed:bg-[#494843]"
          key={option.value}
          onClick={() => onChange(option.value)}
          type="button"
        >
          {option.text}
        </button>
      ))}
    </span>
  );
}

/** The whole row is the switch's label, so tapping anywhere on it works. */
export function SwitchRow({ checked, disabled, label, onChange, sub }: SwitchRowProps) {
  const id = useId();
  return (
    <label className={`${ROW} ${sub ? 'min-h-16' : 'min-h-[52px]'} cursor-pointer`} htmlFor={id}>
      <span className="min-w-0 flex-1 leading-snug">
        <span className="block text-base font-medium">{label}</span>
        {sub && (
          <span className="block text-sm text-quiet" role="status">
            {sub}
          </span>
        )}
      </span>
      <input
        checked={checked}
        className="switch"
        disabled={disabled}
        id={id}
        onChange={(e) => onChange(e.target.checked)}
        role="switch"
        type="checkbox"
      />
    </label>
  );
}

function isLucide(icon: LucideIcon | ReactNode): icon is LucideIcon {
  return typeof icon === 'object' && icon !== null && 'render' in icon;
}

function renderIcon(icon: LucideIcon | ReactNode) {
  if (!isLucide(icon)) return icon;
  const Icon = icon;
  return <Icon aria-hidden className="h-5 w-5" strokeWidth={1.75} />;
}
