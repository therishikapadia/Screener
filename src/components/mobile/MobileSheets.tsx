'use client';

import React, { useState } from 'react';
import { Check, Copy, FileJson, FolderPlus, LogOut, Moon, PenLine, Plus, Search, Sun, Trash2 } from 'lucide-react';
import type { Portfolios } from './types';
import { RowButton } from './MobileAlertsView';
import { Button, Field, IconButton, Segmented, Sheet, inputClass } from './ui';

/* ---------- quick actions (center + button) ---------- */

export function QuickActionsSheet({
  open,
  onClose,
  onSearch,
  onManual,
  onImport,
}: {
  open: boolean;
  onClose: () => void;
  onSearch: () => void;
  onManual: () => void;
  onImport: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Add to portfolio">
      <div className="-mx-1 rounded-3xl bg-[var(--surface-2)] divide-y divide-[var(--hairline)] overflow-hidden">
        <RowButton icon={<Search className="w-5 h-5" />} label="Search & buy a stock" detail="Live price, then log it in one step" onClick={onSearch} />
        <RowButton icon={<PenLine className="w-5 h-5" />} label="Log a transaction" detail="Enter a buy or sell manually" onClick={onManual} />
        <RowButton icon={<FileJson className="w-5 h-5" />} label="Import from JSON" detail="Bulk-load trades from another tool" onClick={onImport} />
      </div>
    </Sheet>
  );
}

/* ---------- add transaction ---------- */

interface TransactionSheetProps {
  open: boolean;
  onClose: () => void;
  portfolios: Portfolios;
  targetPortfolio: string;
  setTargetPortfolio: (p: string) => void;
  ticker: string;
  setTicker: (v: string) => void;
  type: 'BUY' | 'SELL';
  setType: (v: 'BUY' | 'SELL') => void;
  qty: string;
  setQty: (v: string) => void;
  price: string;
  setPrice: (v: string) => void;
  date: string;
  setDate: (v: string) => void;
  onSubmit: (e: React.FormEvent) => Promise<boolean>;
  onCreatePortfolio: () => void;
  loading: boolean;
}

export function TransactionSheet(p: TransactionSheetProps) {
  const names = Object.keys(p.portfolios);
  const qtyN = parseFloat(p.qty);
  const priceN = parseFloat(p.price);
  const total = qtyN > 0 && priceN > 0 ? qtyN * priceN : 0;

  const submit = async (e: React.FormEvent) => {
    if (await p.onSubmit(e)) p.onClose();
  };

  return (
    <Sheet
      open={p.open}
      onClose={p.onClose}
      title="Log transaction"
      footer={
        names.length > 0 && (
          <div className="flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <div className="text-xs text-[var(--text-3)]">Total</div>
              <div className="num text-lg font-semibold truncate">
                ₹{total.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
              </div>
            </div>
            <Button
              type="submit"
              form="txn-form"
              variant={p.type === 'BUY' ? 'gain' : 'loss'}
              className="flex-1"
              disabled={p.loading || !p.ticker || !p.qty || !p.price || !p.targetPortfolio}
            >
              {p.type === 'BUY' ? 'Log buy' : 'Log sell'}
            </Button>
          </div>
        )
      }
    >
      {names.length === 0 ? (
        <div className="py-6 text-center">
          <p className="text-[15px] text-[var(--text-2)] mb-4">Create a portfolio first to log trades into it.</p>
          <Button onClick={p.onCreatePortfolio}>
            <FolderPlus className="w-5 h-5" /> Create portfolio
          </Button>
        </div>
      ) : (
        <form id="txn-form" onSubmit={submit} className="flex flex-col gap-4">
          <Segmented
            value={p.type}
            onChange={p.setType}
            options={[
              { value: 'BUY', label: <span className={p.type === 'BUY' ? 'text-[var(--gain)] font-semibold' : ''}>Buy</span> },
              { value: 'SELL', label: <span className={p.type === 'SELL' ? 'text-[var(--loss)] font-semibold' : ''}>Sell</span> },
            ]}
          />
          <Field label="Portfolio">
            <select className={inputClass} value={p.targetPortfolio} onChange={(e) => p.setTargetPortfolio(e.target.value)} required>
              {!p.targetPortfolio && <option value="">Select a portfolio</option>}
              {names.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Stock symbol" hint="NSE assumed — “.NS” is added automatically">
            <input
              className={`${inputClass} uppercase`}
              placeholder="INFY"
              autoCapitalize="characters"
              autoCorrect="off"
              value={p.ticker}
              onChange={(e) => p.setTicker(e.target.value)}
              required
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Quantity">
              <input
                className={`${inputClass} num`}
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                placeholder="0"
                value={p.qty}
                onChange={(e) => p.setQty(e.target.value)}
                required
              />
            </Field>
            <Field label="Price (₹)">
              <input
                className={`${inputClass} num`}
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                placeholder="0.00"
                value={p.price}
                onChange={(e) => p.setPrice(e.target.value)}
                required
              />
            </Field>
          </div>
          <Field label="Trade date">
            <input className={inputClass} type="date" value={p.date} max={new Date().toISOString().split('T')[0]} onChange={(e) => p.setDate(e.target.value)} required />
          </Field>
        </form>
      )}
    </Sheet>
  );
}

/* ---------- JSON import ---------- */

const SAMPLE = `[
  {
    "portfolio": "Long Term",
    "ticker": "RELIANCE.NS",
    "type": "BUY",
    "quantity": 10,
    "price": 2450.5,
    "date": "2024-01-15"
  }
]`;

export function ImportSheet({
  open,
  onClose,
  text,
  setText,
  error,
  onSubmit,
  loading,
}: {
  open: boolean;
  onClose: () => void;
  text: string;
  setText: (v: string) => void;
  error: string | null;
  onSubmit: (e: React.FormEvent) => Promise<boolean>;
  loading: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const submit = async (e: React.FormEvent) => {
    if (await onSubmit(e)) onClose();
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      tall
      title="Import from JSON"
      subtitle="Paste an array of transactions. Portfolios are created automatically."
      footer={
        <Button type="submit" form="import-form" className="w-full" disabled={loading || !text.trim()}>
          Import transactions
        </Button>
      }
    >
      <form id="import-form" onSubmit={submit} className="flex flex-col gap-3">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={SAMPLE}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          className="w-full min-h-[240px] p-4 rounded-2xl bg-[var(--surface-2)] font-mono text-[13px] leading-relaxed text-[var(--text-1)] placeholder:text-[var(--text-3)] border border-transparent focus:border-[var(--text-2)] focus:outline-none"
        />
        {error && <p className="text-sm text-[var(--loss)] bg-[var(--loss-soft)] rounded-2xl px-4 py-3">{error}</p>}
        <div className="flex gap-2">
          <Button
            variant="secondary"
            className="flex-1 h-11 text-sm"
            onClick={() => {
              navigator.clipboard?.writeText(SAMPLE);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} Copy sample
          </Button>
          <Button variant="secondary" className="flex-1 h-11 text-sm" onClick={() => setText(SAMPLE)}>
            Use sample
          </Button>
        </div>
        <p className="text-[13px] text-[var(--text-3)]">
          Required fields: portfolio, ticker, type (BUY/SELL), quantity, price. Date is optional (YYYY-MM-DD).
        </p>
      </form>
    </Sheet>
  );
}

/* ---------- portfolio switcher ---------- */

export function PortfolioSheet({
  open,
  onClose,
  portfolios,
  selected,
  onSelect,
  onCreate,
  onDelete,
}: {
  open: boolean;
  onClose: () => void;
  portfolios: Portfolios;
  selected: string;
  onSelect: (name: string) => void;
  onCreate: (name: string) => Promise<void>;
  onDelete: (name: string) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [editing, setEditing] = useState(false);
  const names = Object.keys(portfolios);
  const totalTx = names.reduce((s, n) => s + (portfolios[n]?.length || 0), 0);

  const close = () => {
    setCreating(false);
    setEditing(false);
    setName('');
    onClose();
  };

  const row = (key: string, label: string, count: number) => {
    const active = selected === key;
    return (
      <div key={key} className="flex items-center">
        <button
          type="button"
          onClick={() => {
            onSelect(key);
            close();
          }}
          className="flex-1 flex items-center gap-3 px-4 py-3.5 text-left active:bg-[var(--surface-3)]"
        >
          <span className="flex-1 min-w-0">
            <span className="block text-[15px] font-medium truncate">{label}</span>
            <span className="block text-[13px] text-[var(--text-2)]">
              {count} {count === 1 ? 'transaction' : 'transactions'}
            </span>
          </span>
          {active && !editing && <Check className="w-5 h-5 text-[var(--gain)]" />}
        </button>
        {editing && key !== 'MASTER_ROLLUP' && (
          <IconButton label={`Delete ${label}`} onClick={() => onDelete(key)} className="mr-1 text-[var(--loss)]">
            <Trash2 className="w-5 h-5" />
          </IconButton>
        )}
      </div>
    );
  };

  return (
    <Sheet
      open={open}
      onClose={close}
      title="Portfolios"
      footer={
        creating ? (
          <form
            className="flex gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!name.trim()) return;
              await onCreate(name.trim());
              close();
            }}
          >
            <input
              autoFocus
              className={inputClass}
              placeholder="Portfolio name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Button type="submit" disabled={!name.trim()}>
              Create
            </Button>
          </form>
        ) : (
          <div className="flex gap-2">
            {names.length > 0 && (
              <Button variant="secondary" className="flex-1" onClick={() => setEditing((v) => !v)}>
                {editing ? 'Done' : 'Edit'}
              </Button>
            )}
            <Button className="flex-[2]" onClick={() => setCreating(true)}>
              <Plus className="w-5 h-5" /> New portfolio
            </Button>
          </div>
        )
      }
    >
      <div className="rounded-3xl bg-[var(--surface-2)] divide-y divide-[var(--hairline)] overflow-hidden">
        {row('MASTER_ROLLUP', 'All portfolios', totalTx)}
        {names.map((n) => row(n, n, portfolios[n]?.length || 0))}
      </div>
    </Sheet>
  );
}

/* ---------- account ---------- */

export function AccountSheet({
  open,
  onClose,
  username,
  theme,
  toggleTheme,
  onLogout,
}: {
  open: boolean;
  onClose: () => void;
  username: string;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  onLogout: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose}>
      <div className="flex flex-col items-center pt-2 pb-5">
        <span className="w-16 h-16 rounded-full bg-[var(--surface-3)] text-2xl font-semibold uppercase flex items-center justify-center">
          {username.slice(0, 1)}
        </span>
        <div className="text-lg font-semibold mt-3">{username}</div>
        <div className="text-[13px] text-[var(--text-2)]">Synced to the cloud</div>
      </div>
      <div className="-mx-1 rounded-3xl bg-[var(--surface-2)] divide-y divide-[var(--hairline)] overflow-hidden">
        <RowButton
          icon={theme === 'dark' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
          label="Appearance"
          detail={theme === 'dark' ? 'Dark' : 'Light'}
          onClick={toggleTheme}
          trailing={<span className="text-sm text-[var(--text-2)]">Switch</span>}
        />
        <RowButton
          icon={<LogOut className="w-5 h-5" />}
          label="Log out"
          danger
          onClick={() => {
            onClose();
            onLogout();
          }}
        />
      </div>
    </Sheet>
  );
}
