'use client';

import React from 'react';
import { Bell, LayoutGrid, LineChart, Plus, Wallet } from 'lucide-react';
import type { MobileTab } from './types';

interface MobileBottomNavProps {
  activeTab: MobileTab;
  setActiveTab: (tab: MobileTab) => void;
  alertsCount: number;
  onPrimaryAction: () => void;
}

const ITEMS: { id: MobileTab; label: string; icon: React.ElementType }[] = [
  { id: 'HOLDINGS', label: 'Holdings', icon: Wallet },
  { id: 'CHARTS', label: 'Charts', icon: LineChart },
  { id: 'ALERTS', label: 'Alerts', icon: Bell },
  { id: 'MORE', label: 'More', icon: LayoutGrid },
];

export function MobileBottomNav({ activeTab, setActiveTab, alertsCount, onPrimaryAction }: MobileBottomNavProps) {
  const renderItem = (item: (typeof ITEMS)[number]) => {
    const active = activeTab === item.id;
    const Icon = item.icon;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          setActiveTab(item.id);
          window.scrollTo({ top: 0 });
        }}
        aria-current={active ? 'page' : undefined}
        className="press flex-1 h-14 flex flex-col items-center justify-center gap-1"
      >
        <span
          className={`relative flex items-center justify-center w-14 h-7 rounded-full transition-colors ${
            active ? 'bg-[var(--surface-3)]' : ''
          }`}
        >
          <Icon
            className={`w-[22px] h-[22px] ${active ? 'text-[var(--text-1)]' : 'text-[var(--text-3)]'}`}
            strokeWidth={active ? 2.25 : 1.75}
          />
          {item.id === 'ALERTS' && alertsCount > 0 && (
            <span className="num absolute -top-0.5 right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--loss)] text-white text-[11px] font-semibold flex items-center justify-center ring-2 ring-[var(--surface)]">
              {alertsCount > 9 ? '9+' : alertsCount}
            </span>
          )}
        </span>
        <span
          className={`text-xs ${active ? 'font-semibold text-[var(--text-1)]' : 'font-medium text-[var(--text-3)]'}`}
        >
          {item.label}
        </span>
      </button>
    );
  };

  return (
    <nav
      aria-label="Primary"
      className="fixed bottom-0 inset-x-0 z-40 bg-[var(--surface)]/90 backdrop-blur-xl border-t border-[var(--hairline)] pb-[var(--sab)]"
    >
      <div className="flex items-center max-w-lg mx-auto px-1 pt-1.5 pb-1">
        {ITEMS.slice(0, 2).map(renderItem)}
        <div className="flex-1 flex justify-center">
          <button
            type="button"
            onClick={onPrimaryAction}
            aria-label="Add transaction or stock"
            className="press w-14 h-14 -mt-1 rounded-2xl bg-[var(--text-1)] text-[var(--app-bg)] flex items-center justify-center shadow-lg"
          >
            <Plus className="w-7 h-7" strokeWidth={2.25} />
          </button>
        </div>
        {ITEMS.slice(2).map(renderItem)}
      </div>
    </nav>
  );
}
