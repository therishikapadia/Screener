'use client';

import React, { useState } from 'react';
import {
  Activity,
  ArrowDownToLine,
  ArrowUpToLine,
  BellOff,
  BellPlus,
  ChevronRight,
  RefreshCw,
  Scale,
  ShieldCheck,
  Trash2,
  TrendingDown,
  TrendingUp,
  Waves,
} from 'lucide-react';
import type { Anomaly, PriceAlert } from './types';
import { Button, EmptyState, Field, IconButton, Segmented, Sheet, displayTicker, inputClass, inr } from './ui';

const ANOMALY_META: Record<string, { label: string; icon: React.ElementType; tone: string }> = {
  PRICE_VOLATILITY: { label: 'Big move', icon: Activity, tone: 'warn' },
  VOLUME_SPIKE: { label: 'Volume spike', icon: Waves, tone: 'info' },
  VOLUME_DECLINE: { label: 'Thin volume', icon: Waves, tone: 'neutral' },
  HIGH_52W: { label: 'Near 52W high', icon: ArrowUpToLine, tone: 'gain' },
  LOW_52W: { label: 'Near 52W low', icon: ArrowDownToLine, tone: 'loss' },
};

const toneBg: Record<string, string> = {
  warn: 'bg-[var(--warn-soft)] text-[var(--warn)]',
  info: 'bg-[var(--info-soft)] text-[var(--info)]',
  gain: 'bg-[var(--gain-soft)] text-[var(--gain)]',
  loss: 'bg-[var(--loss-soft)] text-[var(--loss)]',
  neutral: 'bg-[var(--surface-2)] text-[var(--text-2)]',
};

interface MobileAlertsViewProps {
  anomalies: Anomaly[];
  alerts: PriceAlert[];
  livePrices: Record<string, number>;
  onNewAlert: () => void;
  onDeleteAlert: (id: string) => void;
  onOpenFairValue: () => void;
  onRunCheck: () => void;
  loading: boolean;
}

export function MobileAlertsView({
  anomalies,
  alerts,
  livePrices,
  onNewAlert,
  onDeleteAlert,
  onOpenFairValue,
  onRunCheck,
  loading,
}: MobileAlertsViewProps) {
  const [tab, setTab] = useState<'TARGETS' | 'SIGNALS'>(alerts.length === 0 && anomalies.length > 0 ? 'SIGNALS' : 'TARGETS');

  return (
    <div className="px-4 pb-6">
      <h1 className="text-[28px] font-semibold tracking-tight px-1 mb-4">Alerts</h1>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'TARGETS', label: `Price targets${alerts.length ? ` · ${alerts.length}` : ''}` },
          { value: 'SIGNALS', label: `Unusual activity${anomalies.length ? ` · ${anomalies.length}` : ''}` },
        ]}
      />

      {tab === 'TARGETS' && (
        <div className="mt-4 anim-rise">
          {alerts.length === 0 ? (
            <EmptyState
              icon={<BellOff className="w-7 h-7" />}
              title="No price targets"
              body="Get notified when a stock crosses a price you care about."
              action={<Button onClick={onNewAlert}>Create alert</Button>}
            />
          ) : (
            <>
              <ul className="bg-[var(--surface)] rounded-3xl border border-[var(--hairline)] divide-y divide-[var(--hairline)] overflow-hidden">
                {alerts.map((a) => {
                  const live = livePrices[a.ticker] ?? livePrices[`${a.ticker}.NS`];
                  const distance = live ? ((a.targetPrice - live) / live) * 100 : null;
                  const Icon = a.condition === 'ABOVE' ? TrendingUp : TrendingDown;
                  return (
                    <li key={a.id} className="flex items-center gap-3 pl-4 pr-1 py-3">
                      <span className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${a.condition === 'ABOVE' ? toneBg.gain : toneBg.loss}`}>
                        <Icon className="w-5 h-5" />
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="text-[15px] font-semibold truncate">{displayTicker(a.ticker)}</div>
                        <div className="num text-[13px] text-[var(--text-2)]">
                          {a.condition === 'ABOVE' ? 'Rises above' : 'Falls below'} {inr(a.targetPrice)}
                        </div>
                      </div>
                      {distance !== null && (
                        <span className="num text-[13px] text-[var(--text-3)] whitespace-nowrap">
                          {Math.abs(distance).toFixed(1)}% away
                        </span>
                      )}
                      <IconButton label={`Delete alert for ${a.ticker}`} onClick={() => onDeleteAlert(a.id)} className="text-[var(--text-3)]">
                        <Trash2 className="w-[18px] h-[18px]" />
                      </IconButton>
                    </li>
                  );
                })}
              </ul>
              <Button className="w-full mt-4" onClick={onNewAlert}>
                <BellPlus className="w-5 h-5" /> New alert
              </Button>
            </>
          )}

          <div className="mt-6 bg-[var(--surface)] rounded-3xl border border-[var(--hairline)] divide-y divide-[var(--hairline)] overflow-hidden">
            <RowButton icon={<Scale className="w-5 h-5" />} label="Custom fair values" detail="Override the model's fair value" onClick={onOpenFairValue} />
            <RowButton
              icon={<RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />}
              label="Check alerts now"
              detail="Evaluate every target against live prices"
              onClick={onRunCheck}
              disabled={loading}
            />
          </div>
        </div>
      )}

      {tab === 'SIGNALS' && (
        <div className="mt-4 anim-rise">
          {anomalies.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck className="w-7 h-7" />}
              title="All quiet"
              body="No unusual price or volume activity across your holdings right now."
            />
          ) : (
            <ul className="flex flex-col gap-2">
              {anomalies.map((a, i) => {
                const meta = ANOMALY_META[a.type] ?? { label: a.type, icon: Activity, tone: 'neutral' };
                const Icon = meta.icon;
                return (
                  <li key={`${a.symbol}-${a.type}-${i}`} className="flex gap-3 p-4 rounded-3xl bg-[var(--surface)] border border-[var(--hairline)]">
                    <span className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${toneBg[meta.tone]}`}>
                      <Icon className="w-5 h-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[15px] font-semibold">{displayTicker(a.symbol)}</span>
                        <span className="text-xs text-[var(--text-3)] whitespace-nowrap">{a.date}</span>
                      </div>
                      <div className="text-[13px] font-medium text-[var(--text-1)] mt-0.5">{meta.label}</div>
                      <p className="text-[13px] text-[var(--text-2)] mt-1 leading-relaxed">{a.desc}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function RowButton({
  icon,
  label,
  detail,
  onClick,
  disabled,
  trailing,
  danger,
}: {
  icon: React.ReactNode;
  label: string;
  detail?: string;
  onClick: () => void;
  disabled?: boolean;
  trailing?: React.ReactNode;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="w-full flex items-center gap-3 px-4 py-3.5 text-left active:bg-[var(--surface-2)] disabled:opacity-50 transition-colors"
    >
      <span
        className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
          danger ? 'bg-[var(--loss-soft)] text-[var(--loss)]' : 'bg-[var(--surface-2)] text-[var(--text-1)]'
        }`}
      >
        {icon}
      </span>
      <span className="flex-1 min-w-0">
        <span className={`block text-[15px] font-medium ${danger ? 'text-[var(--loss)]' : 'text-[var(--text-1)]'}`}>{label}</span>
        {detail && <span className="block text-[13px] text-[var(--text-2)] truncate">{detail}</span>}
      </span>
      {trailing ?? (!danger && <ChevronRight className="w-5 h-5 text-[var(--text-3)] shrink-0" />)}
    </button>
  );
}

/* ---------- sheets ---------- */

interface AlertFormSheetProps {
  open: boolean;
  onClose: () => void;
  ticker: string;
  setTicker: (v: string) => void;
  price: string;
  setPrice: (v: string) => void;
  condition: 'ABOVE' | 'BELOW';
  setCondition: (v: 'ABOVE' | 'BELOW') => void;
  onSubmit: (e: React.FormEvent) => Promise<boolean>;
  loading: boolean;
  livePrice?: number;
}

export function AlertFormSheet({
  open,
  onClose,
  ticker,
  setTicker,
  price,
  setPrice,
  condition,
  setCondition,
  onSubmit,
  loading,
  livePrice,
}: AlertFormSheetProps) {
  const submit = async (e: React.FormEvent) => {
    if (await onSubmit(e)) onClose();
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="New price alert"
      footer={
        <Button type="submit" form="alert-form" className="w-full" disabled={loading || !ticker || !price}>
          Create alert
        </Button>
      }
    >
      <form id="alert-form" onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Stock symbol" hint="NSE symbol, e.g. RELIANCE or TCS">
          <input
            className={`${inputClass} uppercase`}
            placeholder="RELIANCE"
            autoCapitalize="characters"
            autoCorrect="off"
            value={ticker}
            onChange={(e) => setTicker(e.target.value)}
            required
          />
        </Field>
        <Field label="Notify me when price">
          <Segmented
            value={condition}
            onChange={setCondition}
            options={[
              { value: 'ABOVE', label: 'Rises above' },
              { value: 'BELOW', label: 'Falls below' },
            ]}
          />
        </Field>
        <Field label="Target price (₹)" hint={livePrice ? `Current price ${inr(livePrice)}` : undefined}>
          <input
            className={`${inputClass} num`}
            type="number"
            inputMode="decimal"
            step="any"
            min="0"
            placeholder="0.00"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            required
          />
        </Field>
      </form>
    </Sheet>
  );
}

interface FairValueSheetProps {
  open: boolean;
  onClose: () => void;
  ticker: string;
  setTicker: (v: string) => void;
  value: string;
  setValue: (v: string) => void;
  onSubmit: (e: React.FormEvent) => Promise<boolean>;
  loading: boolean;
}

export function FairValueSheet({ open, onClose, ticker, setTicker, value, setValue, onSubmit, loading }: FairValueSheetProps) {
  const submit = async (e: React.FormEvent) => {
    if (await onSubmit(e)) onClose();
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Custom fair value"
      subtitle="Replaces the model's estimate in valuation and margin of safety."
      footer={
        <Button type="submit" form="fv-form" className="w-full" disabled={loading || !ticker}>
          {value ? 'Save fair value' : 'Reset to model value'}
        </Button>
      }
    >
      <form id="fv-form" onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Stock symbol">
          <input
            className={`${inputClass} uppercase`}
            placeholder="TCS.NS"
            autoCapitalize="characters"
            autoCorrect="off"
            value={ticker}
            onChange={(e) => setTicker(e.target.value)}
            required
          />
        </Field>
        <Field label="Fair value (₹)" hint="Leave empty to go back to the model's value">
          <input
            className={`${inputClass} num`}
            type="number"
            inputMode="decimal"
            step="any"
            min="0"
            placeholder="0.00"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </Field>
      </form>
    </Sheet>
  );
}
