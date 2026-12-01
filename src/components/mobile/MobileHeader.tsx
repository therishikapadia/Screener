'use client';

import React from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { IconButton } from './ui';

interface MobileHeaderProps {
  username: string;
  selectedPortfolio: string;
  onOpenPortfolios: () => void;
  onOpenSearch: () => void;
  onOpenAccount: () => void;
}

export function portfolioLabel(name: string) {
  return name === 'MASTER_ROLLUP' ? 'All portfolios' : name;
}

export function MobileHeader({
  username,
  selectedPortfolio,
  onOpenPortfolios,
  onOpenSearch,
  onOpenAccount,
}: MobileHeaderProps) {
  return (
    <header className="sticky top-0 z-30 pt-safe bg-[var(--app-bg)]/85 backdrop-blur-xl">
      <div className="flex items-center gap-1 h-14 pl-4 pr-2">
        <button
          type="button"
          onClick={onOpenPortfolios}
          className="press flex-1 min-w-0 flex flex-col items-start text-left py-1"
          aria-label="Switch portfolio"
        >
          <span className="text-xs font-medium text-[var(--text-3)] leading-none">Portfolio</span>
          <span className="flex items-center gap-1 mt-1 max-w-full">
            <span className="text-[17px] font-semibold tracking-tight truncate text-[var(--text-1)]">
              {portfolioLabel(selectedPortfolio)}
            </span>
            <ChevronDown className="w-4 h-4 shrink-0 text-[var(--text-2)]" />
          </span>
        </button>

        <IconButton label="Search stocks" onClick={onOpenSearch}>
          <Search className="w-[22px] h-[22px]" />
        </IconButton>

        <button
          type="button"
          onClick={onOpenAccount}
          aria-label="Account and settings"
          className="press w-11 h-11 flex items-center justify-center"
        >
          <span className="w-9 h-9 rounded-full bg-[var(--surface-3)] text-[var(--text-1)] text-sm font-semibold uppercase flex items-center justify-center">
            {username ? username.slice(0, 1) : 'U'}
          </span>
        </button>
      </div>
    </header>
  );
}
