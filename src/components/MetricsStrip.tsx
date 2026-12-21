import { AlertCircle, CheckCircle2, AlertTriangle } from 'lucide-react';
import type { AuditResult } from '../core';

interface MetricsStripProps {
  audit: AuditResult;
}

function getScoreTone(score: number): string {
  if (score >= 90) return 'text-emerald-700 dark:text-emerald-400';
  if (score >= 70) return 'text-amber-700 dark:text-amber-400';
  return 'text-red-700 dark:text-red-400';
}

export function MetricsStrip({ audit }: MetricsStripProps) {
  const { scores, summary, stats, issues } = audit;
  const xmlErrors = issues.filter((i) => i.category === 'xml' && i.severity === 'error').length;
  const xmlWarnings = issues.filter((i) => i.category === 'xml' && i.severity === 'warning').length;

  return (
    <section
      aria-label="Audit score summary"
      className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]"
    >
      {/* Overall / XML Status */}
      <div className="px-4 py-3.5 border-b sm:border-b-0 border-r border-slate-200 dark:border-slate-800">
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Overall Score</div>
        <div className="mt-1 flex items-baseline gap-1.5">
          <span className={`font-mono text-2xl font-semibold tabular-nums ${getScoreTone(scores.overall)}`}>
            {scores.overall}
          </span>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">/100</span>
        </div>
        <div className="mt-0.5 flex items-center gap-1 text-xs">
          {summary.isValidXml ? (
            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Valid XML
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-400 font-medium">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              SAX Errors
            </span>
          )}
        </div>
      </div>

      {/* XML Validity */}
      <div className="px-4 py-3.5 border-b sm:border-b-0 lg:border-r border-slate-200 dark:border-slate-800">
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">XML Validity</div>
        <div className="mt-1 flex items-baseline gap-1.5">
          <span className={`font-mono text-2xl font-semibold tabular-nums ${getScoreTone(scores.xml)}`}>
            {scores.xml}
          </span>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">/100</span>
        </div>
        <div className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          {xmlErrors} err · {xmlWarnings} warn
        </div>
      </div>

      {/* SEO */}
      <div className="px-4 py-3.5 border-b lg:border-b-0 border-r border-slate-200 dark:border-slate-800">
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">SEO</div>
        <div className="mt-1 flex items-baseline gap-1.5">
          <span className={`font-mono text-2xl font-semibold tabular-nums ${getScoreTone(scores.seo)}`}>
            {scores.seo}
          </span>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">/100</span>
        </div>
        <div className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          {stats.headings} headings · meta/OG
        </div>
      </div>

      {/* Accessibility */}
      <div className="px-4 py-3.5 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800">
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Accessibility</div>
        <div className="mt-1 flex items-baseline gap-1.5">
          <span className={`font-mono text-2xl font-semibold tabular-nums ${getScoreTone(scores.accessibility)}`}>
            {scores.accessibility}
          </span>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">/100</span>
        </div>
        <div className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          {stats.images} imgs · {stats.links} links
        </div>
      </div>

      {/* Core Web Vitals */}
      <div className="px-4 py-3.5 border-r border-slate-200 dark:border-slate-800">
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Core Web Vitals</div>
        <div className="mt-1 flex items-baseline gap-1.5">
          <span className={`font-mono text-2xl font-semibold tabular-nums ${getScoreTone(scores.vitals)}`}>
            {scores.vitals}
          </span>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">/100</span>
        </div>
        <div className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          {stats.scripts} scripts · {stats.skinBlocks} skin
        </div>
      </div>

      {/* Blogger Structure & Fixable */}
      <div className="px-4 py-3.5">
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Auto-Fixable</div>
        <div className="mt-1 flex items-baseline gap-1.5">
          <span className={`font-mono text-2xl font-semibold tabular-nums ${summary.fixable > 0 ? 'text-blue-700 dark:text-blue-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
            {summary.fixable}
          </span>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            of {summary.total}
          </span>
        </div>
        <div
          title={`${stats.sections} sections, ${stats.widgets} widgets, ${stats.includables} includables, ${stats.exprAttributes} expr: attributes`}
          className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate"
        >
          {stats.sections} sections · {stats.widgets} widgets
        </div>
      </div>
    </section>
  );
}

export { AlertTriangle };
