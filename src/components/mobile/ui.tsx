'use client';

import React, { useEffect, useId } from 'react';
import { X, ChevronLeft } from 'lucide-react';
import { useBackHandler } from '../../lib/native';

/* ---------- formatting ---------- */

export const inr = (n: number, digits = 2) =>
  `₹${(Number.isFinite(n) ? n : 0).toLocaleString('en-IN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;

/** Compact Indian notation: ₹1.24L, ₹3.10Cr */
export const inrCompact = (n: number) => {
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)}Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)}L`;
  if (abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(1)}K`;
  return `${sign}₹${abs.toFixed(0)}`;
};

export const signed = (n: number, fmt: (x: number) => string) =>
  `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmt(Math.abs(n))}`;

export const pct = (n: number | null | undefined, digits = 2) =>
  n === null || n === undefined || !Number.isFinite(n) ? '—' : `${n.toFixed(digits)}%`;

export const displayTicker = (t: string) => t.replace(/\.(NS|BO)$/i, '');

export const toneClass = (n: number) =>
  n > 0 ? 'text-[var(--gain)]' : n < 0 ? 'text-[var(--loss)]' : 'text-[var(--text-2)]';

/* ---------- bottom sheet ---------- */

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Use most of the screen height (for long forms/lists) */
  tall?: boolean;
}

export function Sheet({ open, onClose, title, subtitle, children, footer, tall }: SheetProps) {
  const titleId = useId();
  useBackHandler(open, onClose);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex flex-col justify-end">
      <button
        aria-label="Close"
        className="absolute inset-0 bg-[var(--scrim)] backdrop-blur-[2px] anim-fade"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        className={`relative w-full max-w-lg mx-auto bg-[var(--surface)] text-[var(--text-1)] rounded-t-[28px] shadow-2xl anim-sheet flex flex-col ${
          tall ? 'h-[92dvh]' : 'max-h-[92dvh]'
        }`}
      >
        <div className="pt-2.5 pb-1 flex justify-center shrink-0">
          <span className="h-1.5 w-10 rounded-full bg-[var(--surface-3)]" />
        </div>
        {(title || subtitle) && (
          <div className="flex items-start justify-between gap-3 px-5 pt-1 pb-3 shrink-0">
            <div className="min-w-0">
              {title && (
                <h2 id={titleId} className="text-lg font-semibold tracking-tight truncate">
                  {title}
                </h2>
              )}
              {subtitle && <div className="text-sm text-[var(--text-2)] mt-0.5">{subtitle}</div>}
            </div>
            <IconButton label="Close" onClick={onClose} className="-mr-2 -mt-1">
              <X className="w-5 h-5" />
            </IconButton>
          </div>
        )}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-4">{children}</div>
        {footer && (
          <div className="shrink-0 px-5 pt-3 border-t border-[var(--hairline)] pb-[calc(var(--sab)+16px)]">
            {footer}
          </div>
        )}
        {!footer && <div className="shrink-0 h-[calc(var(--sab)+8px)]" />}
      </div>
    </div>
  );
}

/* ---------- full-screen sub page (used inside "More") ---------- */

export function SubPage({
  title,
  onBack,
  children,
  action,
}: {
  title: string;
  onBack: () => void;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  useBackHandler(true, onBack);
  return (
    <div className="anim-rise">
      <div className="flex items-center gap-1 px-2 pt-1 pb-3">
        <IconButton label="Back" onClick={onBack}>
          <ChevronLeft className="w-6 h-6" />
        </IconButton>
        <h2 className="text-xl font-semibold tracking-tight flex-1 truncate">{title}</h2>
        {action}
      </div>
      <div className="px-4">{children}</div>
    </div>
  );
}

/* ---------- primitives ---------- */

export function IconButton({
  label,
  onClick,
  children,
  className = '',
  disabled,
}: {
  label: string;
  onClick?: () => void;
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={`press w-11 h-11 shrink-0 inline-flex items-center justify-center rounded-full text-[var(--text-1)] hover:bg-[var(--surface-2)] disabled:opacity-40 ${className}`}
    >
      {children}
    </button>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'gain' | 'loss';

const buttonStyles: Record<ButtonVariant, string> = {
  primary: 'bg-[var(--text-1)] text-[var(--app-bg)]',
  secondary: 'bg-[var(--surface-2)] text-[var(--text-1)]',
  ghost: 'bg-transparent text-[var(--text-1)] hover:bg-[var(--surface-2)]',
  danger: 'bg-[var(--loss-soft)] text-[var(--loss)]',
  gain: 'bg-[var(--gain)] text-white',
  loss: 'bg-[var(--loss)] text-white',
};

export function Button({
  variant = 'primary',
  className = '',
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return (
    <button
      type="button"
      {...rest}
      className={`press h-12 px-5 rounded-2xl text-[15px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 disabled:pointer-events-none ${buttonStyles[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className = '',
}: {
  options: { value: T; label: React.ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={`flex p-1 rounded-2xl bg-[var(--surface-2)] ${className}`}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={`flex-1 min-h-10 px-2 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
              active
                ? 'bg-[var(--seg-active)] text-[var(--text-1)] shadow-sm'
                : 'text-[var(--text-2)]'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Chip({
  active,
  onClick,
  children,
}: {
  active?: boolean;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`press h-9 px-3.5 rounded-full text-sm font-medium whitespace-nowrap border transition-colors ${
        active
          ? 'bg-[var(--text-1)] text-[var(--app-bg)] border-transparent'
          : 'bg-[var(--surface)] text-[var(--text-2)] border-[var(--hairline)]'
      }`}
    >
      {children}
    </button>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[13px] font-medium text-[var(--text-2)]">{label}</span>
      {children}
      {hint && <span className="text-xs text-[var(--text-3)]">{hint}</span>}
    </label>
  );
}

export const inputClass =
  'w-full h-12 px-4 rounded-2xl bg-[var(--surface-2)] text-[16px] text-[var(--text-1)] placeholder:text-[var(--text-3)] border border-transparent focus:border-[var(--text-2)] focus:outline-none transition-colors';

export function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`bg-[var(--surface)] rounded-3xl border border-[var(--hairline)] ${className}`}>
      {children}
    </div>
  );
}

export function SectionLabel({
  children,
  action,
}: {
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between px-1 mb-2 mt-6">
      <h3 className="text-[13px] font-semibold uppercase tracking-wide text-[var(--text-3)]">
        {children}
      </h3>
      {action}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center text-center px-6 py-10 gap-2">
      {icon && (
        <div className="w-14 h-14 rounded-2xl bg-[var(--surface-2)] flex items-center justify-center text-[var(--text-2)] mb-2">
          {icon}
        </div>
      )}
      <p className="text-base font-semibold text-[var(--text-1)]">{title}</p>
      {body && <p className="text-sm text-[var(--text-2)] max-w-xs leading-relaxed">{body}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Badge({
  tone = 'neutral',
  children,
}: {
  tone?: 'gain' | 'loss' | 'warn' | 'info' | 'neutral';
  children: React.ReactNode;
}) {
  const tones = {
    gain: 'bg-[var(--gain-soft)] text-[var(--gain)]',
    loss: 'bg-[var(--loss-soft)] text-[var(--loss)]',
    warn: 'bg-[var(--warn-soft)] text-[var(--warn)]',
    info: 'bg-[var(--info-soft)] text-[var(--info)]',
    neutral: 'bg-[var(--surface-2)] text-[var(--text-2)]',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 h-6 px-2 rounded-lg text-xs font-semibold whitespace-nowrap ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export const actionTone = (action: string): 'gain' | 'loss' | 'neutral' => {
  if (action === 'STRONG BUY' || action === 'ACCUMULATE') return 'gain';
  if (action === 'STRONG SELL' || action === 'REDUCE') return 'loss';
  return 'neutral';
};

export function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="w-full flex items-center justify-between gap-4 py-3 text-left"
    >
      <span className="min-w-0">
        <span className="block text-[15px] text-[var(--text-1)]">{label}</span>
        {description && (
          <span className="block text-[13px] text-[var(--text-2)] mt-0.5">{description}</span>
        )}
      </span>
      <span
        className={`relative w-12 h-7 shrink-0 rounded-full transition-colors ${
          checked ? 'bg-[var(--gain)]' : 'bg-[var(--surface-3)]'
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-5' : ''
          }`}
        />
      </span>
    </button>
  );
}
