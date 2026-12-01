'use client';

/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  FileJson,
  FolderOpen,
  Fingerprint,
  Percent,
  Gauge,
  History,
  Mail,
  Newspaper,
  ReceiptText,
  Trash2,
  Users,
} from 'lucide-react';
import type { Allocations, HealthScore, Holding, Portfolios } from './types';
import { RowButton } from './MobileAlertsView';
import { ReturnsTaxPage } from './ReturnsTaxPage';
import type { PortfolioAnalytics } from './usePortfolioAnalytics';
import type { SignalsResponse } from '../../lib/signals/present';
import { Badge, Button, EmptyState, Field, IconButton, SectionLabel, SubPage, Toggle, displayTicker, inputClass, inr } from './ui';

type Page = 'ROOT' | 'SIGNALS' | 'INSIGHTS' | 'RETURNS' | 'TRANSACTIONS' | 'INSIDER' | 'NEWS' | 'NOTIFICATIONS';

interface MobileMoreViewProps {
  page: Page;
  setPage: (p: Page) => void;
  health: HealthScore;
  allocations: Allocations;
  holdings: Holding[];
  portfolios: Portfolios;
  selectedPortfolio: string;
  insiderDeals: any[];
  emailLogs: any[];
  onDeleteTransaction: (id: string) => void;
  onOpenPortfolios: () => void;
  onOpenImport: () => void;
  email: {
    address: string;
    setAddress: (v: string) => void;
    enabled: boolean;
    setEnabled: (v: boolean) => void;
    targets: boolean;
    setTargets: (v: boolean) => void;
    technical: boolean;
    setTechnical: (v: boolean) => void;
    onSave: (e: React.FormEvent) => void;
  };
  loading: boolean;
  analytics: PortfolioAnalytics;
  marketLoading: boolean;
  appLock: { supported: boolean; enabled: boolean; onToggle: (on: boolean) => void; detail?: string };
  signals: SignalsResponse | null;
  /** Rendered as the SIGNALS sub-page body */
  signalsPage: React.ReactNode;
}

export type MorePage = Page;

export function MobileMoreView(props: MobileMoreViewProps) {
  const { page, setPage } = props;
  const back = () => setPage('ROOT');

  if (page === 'INSIGHTS') return <SubPage title="Portfolio insights" onBack={back}><Insights {...props} /></SubPage>;
  if (page === 'SIGNALS')
    return (
      <SubPage title="Momentum signals" onBack={back}>
        {props.signalsPage}
      </SubPage>
    );
  if (page === 'RETURNS')
    return (
      <SubPage title="Returns & tax" onBack={back}>
        <ReturnsTaxPage a={props.analytics} holdings={props.holdings} loading={props.marketLoading} />
      </SubPage>
    );
  if (page === 'TRANSACTIONS') return <SubPage title="Transactions" onBack={back}><Transactions {...props} /></SubPage>;
  if (page === 'INSIDER') return <SubPage title="Insider & bulk deals" onBack={back}><Insider deals={props.insiderDeals} /></SubPage>;
  if (page === 'NEWS') return <SubPage title="News" onBack={back}><News holdings={props.holdings} /></SubPage>;
  if (page === 'NOTIFICATIONS') return <SubPage title="Notifications" onBack={back}><Notifications {...props} /></SubPage>;

  const txCount = Object.values(props.portfolios).reduce((s, l) => s + l.length, 0);

  return (
    <div className="px-4 pb-6">
      <h1 className="text-[28px] font-semibold tracking-tight px-1 mb-4">More</h1>

      <SignalsCard data={props.signals} onOpen={() => setPage('SIGNALS')} />

      <button
        type="button"
        onClick={() => setPage('INSIGHTS')}
        className="press w-full flex items-center gap-4 p-4 rounded-3xl bg-[var(--surface)] border border-[var(--hairline)] text-left mt-3"
      >
        <ScoreRing score={props.health.score} size={64} />
        <span className="flex-1 min-w-0">
          <span className="block text-[13px] text-[var(--text-2)]">Portfolio health</span>
          <span className="block text-lg font-semibold">{healthLabel(props.health.score)}</span>
          <span className="block text-[13px] text-[var(--text-2)] mt-0.5">
            {props.allocations.sectors.length} sectors · top {props.allocations.sectors[0]?.name ?? '—'}
          </span>
        </span>
      </button>

      <SectionLabel>Research</SectionLabel>
      <div className="rounded-3xl bg-[var(--surface)] border border-[var(--hairline)] divide-y divide-[var(--hairline)] overflow-hidden mb-5">
        <RowButton
          icon={<Percent className="w-5 h-5" />}
          label="Returns & tax"
          detail={
            props.analytics.xirrs.overall != null
              ? `XIRR ${(props.analytics.xirrs.overall * 100).toFixed(1)}% · dividends, capital gains`
              : 'XIRR, dividends, capital gains'
          }
          onClick={() => setPage('RETURNS')}
        />
        <RowButton icon={<Gauge className="w-5 h-5" />} label="Insights" detail="Health score, allocation, sectors" onClick={() => setPage('INSIGHTS')} />
        <RowButton icon={<Newspaper className="w-5 h-5" />} label="News" detail="Headlines for stocks you hold" onClick={() => setPage('NEWS')} />
        <RowButton icon={<Users className="w-5 h-5" />} label="Insider & bulk deals" detail={`${props.insiderDeals.length} recent`} onClick={() => setPage('INSIDER')} />
      </div>

      <SectionLabel>Manage</SectionLabel>
      <div className="rounded-3xl bg-[var(--surface)] border border-[var(--hairline)] divide-y divide-[var(--hairline)] overflow-hidden mb-5">
        <RowButton icon={<History className="w-5 h-5" />} label="Transactions" detail={`${txCount} logged`} onClick={() => setPage('TRANSACTIONS')} />
        <RowButton icon={<FolderOpen className="w-5 h-5" />} label="Portfolios" detail={`${Object.keys(props.portfolios).length} portfolios`} onClick={props.onOpenPortfolios} />
        <RowButton icon={<FileJson className="w-5 h-5" />} label="Import from JSON" onClick={props.onOpenImport} />
      </div>

      <SectionLabel>Settings</SectionLabel>
      <div className="rounded-3xl bg-[var(--surface)] border border-[var(--hairline)] overflow-hidden">
        <RowButton icon={<Bell className="w-5 h-5" />} label="Notifications" detail={props.email.enabled ? 'Email alerts on' : 'Email alerts off'} onClick={() => setPage('NOTIFICATIONS')} />
        {props.appLock.supported && (
          <div className="flex items-center gap-3 pl-4 pr-4 border-t border-[var(--hairline)]">
            <span className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 bg-[var(--surface-2)]">
              <Fingerprint className="w-5 h-5" />
            </span>
            <div className="flex-1 min-w-0">
              <Toggle
                checked={props.appLock.enabled}
                onChange={props.appLock.onToggle}
                label="App lock"
                description={props.appLock.detail ?? 'Fingerprint or screen lock to open'}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- signals entry card ---------- */

function SignalsCard({ data, onOpen }: { data: SignalsResponse | null; onOpen: () => void }) {
  const strong = data?.rows.filter((r) => r.label === 'STRONG') ?? [];
  return (
    <button
      type="button"
      onClick={onOpen}
      className="press w-full text-left p-4 rounded-3xl bg-[var(--surface)] border border-[var(--hairline)]"
    >
      <span className="flex items-center gap-3">
        <span className="w-12 h-12 rounded-2xl bg-[var(--gain-soft)] text-[var(--gain)] flex items-center justify-center shrink-0">
          <Activity className="w-6 h-6" />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-[13px] text-[var(--text-2)]">Momentum signals</span>
          <span className="block text-lg font-semibold">
            {data ? `${strong.length} strong of ${data.universeSize}` : 'Loading…'}
          </span>
          <span className="block text-[13px] text-[var(--text-2)] mt-0.5">
            {data ? `Market ${data.regime === 'RISK-ON' ? 'risk-on' : 'risk-off'} · backtested 2006–2026` : 'Ranking ~200 NSE stocks by price momentum'}
          </span>
        </span>
      </span>
      {strong.length > 0 && (
        <span className="flex gap-1.5 mt-3 overflow-hidden">
          {strong.slice(0, 5).map((r) => (
            <span key={r.sym} className="h-7 px-2.5 rounded-lg bg-[var(--surface-2)] text-xs font-semibold inline-flex items-center whitespace-nowrap">
              {r.sym}
            </span>
          ))}
        </span>
      )}
    </button>
  );
}

/* ---------- insights ---------- */

const healthLabel = (s: number) => (s >= 75 ? 'Strong' : s >= 55 ? 'Healthy' : s >= 40 ? 'Needs attention' : 'Weak');
const scoreColor = (s: number) => (s >= 70 ? 'var(--gain)' : s >= 45 ? 'var(--warn)' : 'var(--loss)');

function ScoreRing({ score, size = 120 }: { score: number; size?: number }) {
  const stroke = size > 80 ? 10 : 7;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={scoreColor(score)}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.max(0, Math.min(100, score)) / 100)}
        />
      </svg>
      <span className={`num absolute inset-0 flex items-center justify-center font-semibold ${size > 80 ? 'text-3xl' : 'text-lg'}`}>
        {score}
      </span>
    </span>
  );
}

const SECTOR_COLORS = ['#818cf8', '#22c55e', '#f59e0b', '#f43f5e', '#06b6d4', '#a855f7', '#84cc16', '#ec4899'];

function Insights({ health, allocations }: MobileMoreViewProps) {
  const factors: [string, number, string][] = [
    ['Quality (ROCE)', health.roce, 'Capital efficiency of your companies'],
    ['Valuation', health.valuation, 'P/B relative to industry'],
    ['Diversification', health.diversification, 'Spread across sectors'],
    ['Momentum', health.momentum, "Today's price action"],
  ];
  const caps: [string, number][] = [
    ['Large cap', allocations.large],
    ['Mid cap', allocations.mid],
    ['Small cap', allocations.small],
  ];

  return (
    <div className="pb-4">
      <div className="flex flex-col items-center py-4">
        <ScoreRing score={health.score} size={132} />
        <div className="text-lg font-semibold mt-3">{healthLabel(health.score)}</div>
        <div className="text-[13px] text-[var(--text-2)]">Overall health score out of 100</div>
      </div>

      <div className="rounded-3xl bg-[var(--surface)] border border-[var(--hairline)] p-4 flex flex-col gap-4">
        {factors.map(([label, v, hint]) => (
          <div key={label}>
            <div className="flex justify-between text-[15px]">
              <span>{label}</span>
              <span className="num font-semibold">{v}</span>
            </div>
            <div className="mt-1.5 h-2 rounded-full bg-[var(--surface-3)] overflow-hidden">
              <div className="h-full rounded-full" style={{ width: `${v}%`, background: scoreColor(v) }} />
            </div>
            <div className="text-xs text-[var(--text-3)] mt-1">{hint}</div>
          </div>
        ))}
      </div>

      <SectionLabel>Market cap</SectionLabel>
      <div className="rounded-3xl bg-[var(--surface)] border border-[var(--hairline)] p-4 mb-5">
        <div className="flex h-3 rounded-full overflow-hidden gap-0.5">
          {caps.map(([l, v], i) => (
            <div key={l} style={{ width: `${v}%`, background: SECTOR_COLORS[i] }} />
          ))}
        </div>
        <div className="grid grid-cols-3 mt-3">
          {caps.map(([l, v], i) => (
            <div key={l}>
              <div className="flex items-center gap-1.5 text-[13px] text-[var(--text-2)]">
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: SECTOR_COLORS[i] }} />
                {l}
              </div>
              <div className="num text-base font-semibold mt-0.5">{v.toFixed(1)}%</div>
            </div>
          ))}
        </div>
      </div>

      <SectionLabel>Sectors</SectionLabel>
      {allocations.sectors.length === 0 ? (
        <EmptyState title="No sector data yet" />
      ) : (
        <div className="rounded-3xl bg-[var(--surface)] border border-[var(--hairline)] px-4 divide-y divide-[var(--hairline)]">
          {allocations.sectors.map((s, i) => (
            <div key={s.name} className="py-3">
              <div className="flex justify-between gap-3 text-[15px]">
                <span className="flex items-center gap-2 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: SECTOR_COLORS[i % SECTOR_COLORS.length] }} />
                  <span className="truncate">{s.name}</span>
                </span>
                <span className="num font-semibold">{s.percentage.toFixed(1)}%</span>
              </div>
              <div className="flex items-center gap-3 mt-1.5">
                <div className="flex-1 h-1.5 rounded-full bg-[var(--surface-3)] overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${s.percentage}%`, background: SECTOR_COLORS[i % SECTOR_COLORS.length] }} />
                </div>
                <span className="num text-[13px] text-[var(--text-2)] w-20 text-right">{inr(s.value, 0)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
      {allocations.sectors[0]?.percentage > 40 && (
        <p className="mt-3 text-[13px] text-[var(--warn)] bg-[var(--warn-soft)] rounded-2xl px-4 py-3">
          {allocations.sectors[0].name} is {allocations.sectors[0].percentage.toFixed(0)}% of this portfolio — consider whether that concentration is intended.
        </p>
      )}
    </div>
  );
}

/* ---------- transactions ---------- */

function Transactions({ portfolios, selectedPortfolio, onDeleteTransaction }: MobileMoreViewProps) {
  const [filter, setFilter] = useState<'ALL' | 'BUY' | 'SELL'>('ALL');
  const list = useMemo(() => {
    const src =
      selectedPortfolio === 'MASTER_ROLLUP'
        ? Object.entries(portfolios).flatMap(([p, txs]) => txs.map((t) => ({ ...t, portfolio: p })))
        : (portfolios[selectedPortfolio] || []).map((t) => ({ ...t, portfolio: selectedPortfolio }));
    return src
      .filter((t) => filter === 'ALL' || t.type === filter)
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [portfolios, selectedPortfolio, filter]);

  const groups = useMemo(() => {
    const g: Record<string, typeof list> = {};
    list.forEach((t) => {
      const d = t.date ? new Date(t.date) : null;
      const key = d && !isNaN(d.getTime()) ? d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) : 'Undated';
      (g[key] ||= []).push(t);
    });
    return Object.entries(g);
  }, [list]);

  return (
    <div className="pb-4">
      <div className="flex gap-2 mb-4">
        {(['ALL', 'BUY', 'SELL'] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`press h-9 px-4 rounded-full text-sm font-medium ${
              filter === f ? 'bg-[var(--text-1)] text-[var(--app-bg)]' : 'bg-[var(--surface)] border border-[var(--hairline)] text-[var(--text-2)]'
            }`}
          >
            {f === 'ALL' ? 'All' : f === 'BUY' ? 'Buys' : 'Sells'}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <EmptyState icon={<ReceiptText className="w-7 h-7" />} title="No transactions" body="Trades you log will appear here." />
      ) : (
        groups.map(([month, txs]) => (
          <div key={month} className="mb-4">
            <SectionLabel>{month}</SectionLabel>
            <ul className="rounded-3xl bg-[var(--surface)] border border-[var(--hairline)] divide-y divide-[var(--hairline)] overflow-hidden">
              {txs.map((t) => {
                const buy = t.type === 'BUY';
                return (
                  <li key={t.id} className="flex items-center gap-3 pl-4 pr-1 py-3">
                    <span
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                        buy ? 'bg-[var(--gain-soft)] text-[var(--gain)]' : 'bg-[var(--loss-soft)] text-[var(--loss)]'
                      }`}
                    >
                      {buy ? <ArrowDownLeft className="w-5 h-5" /> : <ArrowUpRight className="w-5 h-5" />}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between gap-2">
                        <span className="text-[15px] font-semibold truncate">{displayTicker(t.ticker)}</span>
                        <span className="num text-[15px] font-semibold">{inr(t.quantity * t.price, 0)}</span>
                      </div>
                      <div className="num flex justify-between gap-2 text-[13px] text-[var(--text-2)]">
                        <span className="truncate">
                          {buy ? 'Bought' : 'Sold'} {t.quantity} @ {inr(t.price)}
                        </span>
                        <span className="whitespace-nowrap">
                          {t.date ? new Date(t.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : ''}
                        </span>
                      </div>
                      {selectedPortfolio === 'MASTER_ROLLUP' && <div className="text-xs text-[var(--text-3)] mt-0.5">{t.portfolio}</div>}
                    </div>
                    <IconButton label={`Delete ${t.ticker} transaction`} onClick={() => onDeleteTransaction(t.id)} className="text-[var(--text-3)]">
                      <Trash2 className="w-[18px] h-[18px]" />
                    </IconButton>
                  </li>
                );
              })}
            </ul>
          </div>
        ))
      )}
    </div>
  );
}

/* ---------- insider ---------- */

function Insider({ deals }: { deals: any[] }) {
  if (deals.length === 0) {
    return <EmptyState icon={<Users className="w-7 h-7" />} title="No recent deals" body="No insider or bulk deals for your holdings." />;
  }
  return (
    <div className="pb-4">
      <p className="text-[13px] text-[var(--warn)] bg-[var(--warn-soft)] rounded-2xl px-4 py-3 mb-4">
        Simulated data: this feed is generated for demo purposes and is not sourced from NSE/BSE filings.
      </p>
      <ul className="flex flex-col gap-2">
        {deals.map((d, i) => {
          const buy = d.isBuy ?? (String(d.type).includes('Buying') || String(d.type).includes('Bulk'));
          return (
            <li key={`${d.symbol}-${i}`} className="p-4 rounded-3xl bg-[var(--surface)] border border-[var(--hairline)]">
              <div className="flex justify-between items-center gap-2">
                <span className="text-[15px] font-semibold">{displayTicker(String(d.symbol || ''))}</span>
                <Badge tone={buy ? 'gain' : 'loss'}>{d.type}</Badge>
              </div>
              <div className="num flex justify-between text-[13px] text-[var(--text-2)] mt-2">
                <span>Qty {d.quantity}</span>
                {d.value && d.value !== 'N/A' && <span>{d.value}</span>}
                <span>{d.date}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ---------- news ---------- */

const toEpoch = (v: any): number => {
  if (!v) return 0;
  if (typeof v === 'number') return v < 1e11 ? v * 1000 : v;
  const p = Date.parse(v);
  if (!isNaN(p)) return p;
  const n = Number(v);
  return isNaN(n) ? 0 : n < 1e11 ? n * 1000 : n;
};

const ago = (epoch: number) => {
  if (!epoch) return '';
  const m = Math.floor((Date.now() - epoch) / 60000);
  if (m < 60) return `${Math.max(1, m)}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return new Date(epoch).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

function News({ holdings }: { holdings: Holding[] }) {
  const items = useMemo(() => {
    const seen = new Set<string>();
    const all: any[] = [];
    holdings.forEach((h) =>
      (Array.isArray(h.quote?.news) ? h.quote.news : []).forEach((n: any) => {
        if (!n?.title || seen.has(n.title)) return;
        seen.add(n.title);
        all.push({ ...n, ticker: h.ticker, epoch: toEpoch(n.providerPublishTime) });
      }),
    );
    return all.sort((a, b) => b.epoch - a.epoch).slice(0, 30);
  }, [holdings]);

  if (items.length === 0) {
    return <EmptyState icon={<Newspaper className="w-7 h-7" />} title="No headlines" body="News for your holdings will appear here." />;
  }
  return (
    <ul className="flex flex-col gap-2 pb-4">
      {items.map((n, i) => (
        <li key={i}>
          <a
            href={n.link}
            target="_blank"
            rel="noopener noreferrer"
            className="press block p-4 rounded-3xl bg-[var(--surface)] border border-[var(--hairline)]"
          >
            <div className="flex items-center gap-2 text-xs text-[var(--text-3)]">
              <Badge>{displayTicker(n.ticker)}</Badge>
              <span className="truncate">{n.publisher || 'News'}</span>
              <span className="ml-auto whitespace-nowrap">{ago(n.epoch)}</span>
            </div>
            <p className="text-[15px] font-medium leading-snug mt-2 text-[var(--text-1)]">{n.title}</p>
          </a>
        </li>
      ))}
    </ul>
  );
}

/* ---------- notifications ---------- */

function Notifications({ email, emailLogs, loading }: MobileMoreViewProps) {
  return (
    <form onSubmit={email.onSave} className="pb-4">
      <div className="rounded-3xl bg-[var(--surface)] border border-[var(--hairline)] px-4 divide-y divide-[var(--hairline)]">
        <Toggle checked={email.enabled} onChange={email.setEnabled} label="Email alerts" description="Send alerts to your inbox" />
        <Toggle checked={email.targets} onChange={email.setTargets} label="Price targets" description="When a target price is crossed" />
        <Toggle checked={email.technical} onChange={email.setTechnical} label="Technical signals" description="Volume spikes, big moves, 52-week levels" />
      </div>

      <div className="mt-5">
        <Field label="Email address">
          <input
            type="email"
            inputMode="email"
            autoComplete="email"
            className={inputClass}
            placeholder="you@example.com"
            value={email.address}
            onChange={(e) => email.setAddress(e.target.value)}
          />
        </Field>
      </div>
      <Button type="submit" className="w-full mt-4" disabled={loading}>
        Save preferences
      </Button>

      <SectionLabel>Recent alert emails</SectionLabel>
      {emailLogs.length === 0 ? (
        <EmptyState icon={<Mail className="w-7 h-7" />} title="Nothing sent yet" />
      ) : (
        <ul className="rounded-3xl bg-[var(--surface)] border border-[var(--hairline)] divide-y divide-[var(--hairline)] overflow-hidden">
          {emailLogs.slice(0, 20).map((log: any) => (
            <li key={log.id} className="px-4 py-3">
              <div className="flex justify-between gap-2 text-xs text-[var(--text-3)]">
                <span>{log.ticker ? displayTicker(log.ticker) : log.alert_type}</span>
                <span>{log.sent_at ? new Date(log.sent_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}</span>
              </div>
              <div className="text-[15px] font-medium mt-1">{log.subject}</div>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
