import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Info,
  CheckCircle2,
  Search,
  Wrench,
  ArrowUpRight,
} from 'lucide-react';
import type { AuditCategory, AuditIssue, Severity } from '../core';

interface FindingsPaneProps {
  issues: AuditIssue[];
  activeLine: number | null;
  onSelectIssue: (issue: AuditIssue) => void;
  onRunSafeFix: () => void;
  fixableCount: number;
}

const CATEGORY_TABS: Array<{ id: 'all' | AuditCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'xml', label: 'XML' },
  { id: 'seo', label: 'SEO' },
  { id: 'accessibility', label: 'A11y' },
  { id: 'vitals', label: 'Vitals' },
];

const SEVERITY_META: Record<Severity, { label: string; textClass: string; Icon: typeof AlertCircle }> = {
  error: {
    label: 'Error',
    textClass: 'text-red-700 dark:text-red-400',
    Icon: AlertCircle,
  },
  warning: {
    label: 'Warning',
    textClass: 'text-amber-700 dark:text-amber-400',
    Icon: AlertTriangle,
  },
  info: {
    label: 'Info',
    textClass: 'text-slate-600 dark:text-slate-400',
    Icon: Info,
  },
};

const CATEGORY_LABEL: Record<AuditCategory, string> = {
  xml: 'XML',
  seo: 'SEO',
  accessibility: 'Accessibility',
  vitals: 'Core Web Vitals',
};

export function FindingsPane({
  issues,
  activeLine,
  onSelectIssue,
  onRunSafeFix,
  fixableCount,
}: FindingsPaneProps) {
  const [category, setCategory] = useState<'all' | AuditCategory>('all');
  const [severity, setSeverity] = useState<'all' | Severity>('all');
  const [query, setQuery] = useState('');

  const filteredIssues = useMemo(() => {
    const q = query.trim().toLowerCase();
    return issues.filter((issue) => {
      if (category !== 'all' && issue.category !== category) return false;
      if (severity !== 'all' && issue.severity !== severity) return false;
      if (q) {
        const hay = `${issue.title} ${issue.message} ${issue.ruleId} ${issue.suggestion}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [issues, category, severity, query]);

  const countsByCategory = useMemo(() => {
    const counts: Record<string, number> = { all: issues.length, xml: 0, seo: 0, accessibility: 0, vitals: 0 };
    for (const i of issues) counts[i.category]++;
    return counts;
  }, [issues]);

  return (
    <div className="flex flex-col min-w-0 bg-white dark:bg-[#111827] lg:h-[calc(100vh-225px)] lg:min-h-[565px]">
      {/* Filter Controls Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5 bg-slate-50/80 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div role="tablist" aria-label="Filter findings by category" className="flex items-center gap-1 p-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800/80">
            {CATEGORY_TABS.map((tab) => {
              const isActive = category === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setCategory(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                  <span className="ml-1 font-mono text-[11px] opacity-75 tabular-nums">
                    {countsByCategory[tab.id]}
                  </span>
                </button>
              );
            })}
          </div>

          <select
            aria-label="Filter findings by severity"
            value={severity}
            onChange={(e) => setSeverity(e.target.value as 'all' | Severity)}
            className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
          >
            <option value="all">All severities</option>
            <option value="error">Errors only</option>
            <option value="warning">Warnings only</option>
            <option value="info">Info only</option>
          </select>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search rule ID, message, or tag..."
            aria-label="Search audit findings"
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          />
        </div>
      </div>

      {/* Findings List */}
      <div className="code-scroll flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800/80">
        {issues.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center px-6 py-16">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 dark:text-emerald-400 mb-3" aria-hidden="true" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Theme passed all checks
            </h3>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-sm">
              Zero strict XML syntax errors, SEO gaps, accessibility defects, or Core Web Vitals issues were detected.
            </p>
          </div>
        ) : filteredIssues.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No findings match your current filters.
            </p>
            <button
              type="button"
              onClick={() => {
                setCategory('all');
                setSeverity('all');
                setQuery('');
              }}
              className="mt-3 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Clear filters
            </button>
          </div>
        ) : (
          filteredIssues.map((issue) => {
            const meta = SEVERITY_META[issue.severity];
            const SevIcon = meta.Icon;
            const isSelected = activeLine === issue.line;
            return (
              <div
                key={issue.id}
                className={`transition-colors ${
                  isSelected
                    ? 'bg-blue-50/70 dark:bg-blue-950/30'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-900/50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectIssue(issue)}
                  className="w-full text-left px-4 py-3.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 cursor-pointer"
                >
                  {/* Unboxed quiet metadata line */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`inline-flex items-center gap-1 font-medium ${meta.textClass}`}>
                        <SevIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        {meta.label}
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                      <span className="text-slate-600 dark:text-slate-400">{CATEGORY_LABEL[issue.category]}</span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                      <span className="font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                        Line {issue.line}, Col {issue.column}
                      </span>
                    </div>

                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {issue.fixable ? (
                        <span className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 font-sans font-medium">
                          <Wrench className="w-3 h-3" aria-hidden="true" />
                          Auto-fixable
                        </span>
                      ) : (
                        <span>Manual</span>
                      )}
                      <ArrowUpRight className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
                    </span>
                  </div>

                  <h3 className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {issue.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {issue.message}
                  </p>

                  {issue.snippet && (
                    <pre className="mt-2 px-2.5 py-1.5 rounded bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-800 dark:text-slate-200 overflow-x-auto">
                      <code>{issue.snippet}</code>
                    </pre>
                  )}

                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-700 dark:text-slate-300">Fix:</span>
                    <span>{issue.suggestion}</span>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                    <span className="font-mono text-[11px]">{issue.ruleId}</span>
                  </div>
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Bottom Action Hint when fixable issues exist */}
      {fixableCount > 0 && (
        <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1420] flex items-center justify-between gap-3">
          <span className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            {fixableCount} safe {fixableCount === 1 ? 'fix' : 'fixes'} ready to apply without altering Blogger tags.
          </span>
          <button
            type="button"
            onClick={onRunSafeFix}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
            Preview Safe Fix
          </button>
        </div>
      )}
    </div>
  );
}
