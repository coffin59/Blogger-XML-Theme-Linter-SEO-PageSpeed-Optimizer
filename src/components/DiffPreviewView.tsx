import { useMemo, useState } from 'react';
import { Download, Copy, Check, ArrowRight, CheckCircle2, Info } from 'lucide-react';
import {
  auditBloggerXml,
  computeLineDiff,
  getFixOptionsForMode,
  type AuditResult,
  type FixMode,
  type FixOptions,
  type FixResult,
} from '../core';
import { buildFixedFilename, copyToClipboard, downloadTextFile } from '../utils/download';

interface DiffPreviewViewProps {
  fileName: string;
  beforeAudit: AuditResult;
  fixResult: FixResult;
  fixOptions: FixOptions;
  onFixOptionsChange: (options: FixOptions) => void;
  onApplyFixed: () => void;
  onBackToEditor: () => void;
}

function detectActiveMode(opts: FixOptions): FixMode | 'custom' {
  const modes: FixMode[] = ['safe', 'pagespeed', 'max'];
  for (const mode of modes) {
    const preset = getFixOptionsForMode(mode);
    const same = (Object.keys(preset) as Array<keyof FixOptions>).every(
      (key) => Boolean(opts[key]) === Boolean(preset[key])
    );
    if (same) return mode;
  }
  return 'custom';
}

const MODE_LABELS: Array<{ id: FixMode; label: string }> = [
  { id: 'safe', label: 'Safe XML' },
  { id: 'pagespeed', label: 'PageSpeed Boost' },
  { id: 'max', label: 'Max 90+ Boost' },
];

export function DiffPreviewView({
  fileName,
  beforeAudit,
  fixResult,
  fixOptions,
  onFixOptionsChange,
  onApplyFixed,
  onBackToEditor,
}: DiffPreviewViewProps) {
  const [changesOnly, setChangesOnly] = useState(false);
  const [copied, setCopied] = useState(false);

  const diff = useMemo(
    () => computeLineDiff(fixResult.originalXml, fixResult.fixedXml),
    [fixResult.originalXml, fixResult.fixedXml]
  );

  const afterAudit = useMemo(
    () => auditBloggerXml(fixResult.fixedXml),
    [fixResult.fixedXml]
  );

  const visibleRows = useMemo(() => {
    if (!changesOnly) return diff.rows;
    const keep = new Set<number>();
    diff.rows.forEach((row, idx) => {
      if (row.type !== 'equal') {
        for (let offset = -2; offset <= 2; offset++) {
          const target = idx + offset;
          if (target >= 0 && target < diff.rows.length) keep.add(target);
        }
      }
    });
    return diff.rows.filter((_, idx) => keep.has(idx));
  }, [diff.rows, changesOnly]);

  const handleCopy = async () => {
    const ok = await copyToClipboard(fixResult.fixedXml);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleDownload = () => {
    downloadTextFile(fixResult.fixedXml, buildFixedFilename(fileName), 'application/xml;charset=utf-8');
  };

  const activeMode = detectActiveMode(fixOptions);

  return (
    <div className="flex flex-col min-w-0">
      {/* Before vs After Summary Strip */}
      <div className="px-4 lg:px-6 py-4 bg-white dark:bg-[#111827] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Side-by-side Optimizer &amp; Diff Preview
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            <span className="font-medium text-blue-700 dark:text-blue-400">
              {fixResult.totalFixes} safe edits
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-emerald-700 dark:text-emerald-400">+{diff.stats.added} added</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-amber-700 dark:text-amber-400">~{diff.stats.modified} modified</span>
            {diff.stats.removed > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-red-700 dark:text-red-400">-{diff.stats.removed} removed</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-mono">
              Score {beforeAudit.scores.overall}
              <ArrowRight className="w-3 h-3" aria-hidden="true" />
              <strong className="text-emerald-700 dark:text-emerald-400">{afterAudit.scores.overall}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-mono">
              Vitals {beforeAudit.scores.vitals}
              <ArrowRight className="w-3 h-3" aria-hidden="true" />
              <strong className="text-emerald-700 dark:text-emerald-400">{afterAudit.scores.vitals}</strong>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
          <div className="flex items-center gap-1 p-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800/80">
            <button
              type="button"
              onClick={() => setChangesOnly(false)}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                !changesOnly
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Full file
            </button>
            <button
              type="button"
              onClick={() => setChangesOnly(true)}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                changesOnly
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Changes only
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy fixed'}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Download fixed .xml
          </button>

          <button
            type="button"
            onClick={onApplyFixed}
            disabled={!fixResult.hasChanges}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              fixResult.hasChanges
                ? 'bg-blue-600 hover:bg-blue-700 text-white cursor-pointer'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
            }`}
          >
            {fixResult.hasChanges ? 'Apply to editor' : 'Applied'}
          </button>
        </div>
      </div>

      {/* 3-Mode Selector & Granular Optimization Controls */}
      <div className="px-4 lg:px-6 py-3 bg-slate-50 dark:bg-[#0E1420] border-b border-slate-200 dark:border-slate-800 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Optimization mode:
            </span>
            <div role="tablist" aria-label="Optimization preset mode" className="flex items-center gap-1 p-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800/80">
              {MODE_LABELS.map((mode) => {
                const isSelected = activeMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => onFixOptionsChange(getFixOptionsForMode(mode.id))}
                    className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isSelected
                        ? mode.id === 'max'
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>
            {activeMode === 'custom' && (
              <span className="text-xs text-slate-500 dark:text-slate-400">Custom</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              Projected overall: <strong className={afterAudit.scores.overall >= 90 ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>{afterAudit.scores.overall}/100</strong>
            </span>
            <button
              type="button"
              onClick={onApplyFixed}
              disabled={!fixResult.hasChanges}
              className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                fixResult.hasChanges
                  ? activeMode === 'max'
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                    : 'bg-blue-600 hover:bg-blue-700 text-white cursor-pointer'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
              }`}
            >
              {fixResult.hasChanges
                ? activeMode === 'max'
                  ? 'Apply Max 90+ Boost'
                  : activeMode === 'pagespeed'
                    ? 'Apply PageSpeed Boost'
                    : activeMode === 'safe'
                      ? 'Apply Safe XML'
                      : 'Apply custom fixes'
                : 'Already applied'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
          <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(fixOptions.asyncCss)}
              onChange={(e) => onFixOptionsChange({ ...fixOptions, asyncCss: e.target.checked })}
              className="rounded border-slate-300 dark:border-slate-700 accent-blue-600"
            />
            Async external CSS
          </label>

          <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(fixOptions.deferBodyScripts)}
              onChange={(e) => onFixOptionsChange({ ...fixOptions, deferBodyScripts: e.target.checked })}
              className="rounded border-slate-300 dark:border-slate-700 accent-blue-600"
            />
            Defer body scripts
          </label>

          <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(fixOptions.minifySkinCss)}
              onChange={(e) => onFixOptionsChange({ ...fixOptions, minifySkinCss: e.target.checked })}
              className="rounded border-slate-300 dark:border-slate-700 accent-blue-600"
            />
            Minify &lt;b:skin&gt; CSS
          </label>

          <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(fixOptions.disableBloggerCss)}
              onChange={(e) => onFixOptionsChange({ ...fixOptions, disableBloggerCss: e.target.checked })}
              className="rounded border-slate-300 dark:border-slate-700 accent-emerald-600"
            />
            Disable b:css bundle
          </label>

          <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(fixOptions.disableBloggerJs)}
              onChange={(e) => onFixOptionsChange({ ...fixOptions, disableBloggerJs: e.target.checked })}
              className="rounded border-slate-300 dark:border-slate-700 accent-emerald-600"
            />
            Disable b:js bundle
          </label>

          <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(fixOptions.addAllHeadContent)}
              onChange={(e) => onFixOptionsChange({ ...fixOptions, addAllHeadContent: e.target.checked })}
              className="rounded border-slate-300 dark:border-slate-700 accent-emerald-600"
            />
            Add all-head-content
          </label>

          <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(fixOptions.fixHeadingHierarchy)}
              onChange={(e) => onFixOptionsChange({ ...fixOptions, fixHeadingHierarchy: e.target.checked })}
              className="rounded border-slate-300 dark:border-slate-700 accent-emerald-600"
            />
            Fix skipped headings
          </label>

          <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(fixOptions.preloadHeroImage)}
              onChange={(e) => onFixOptionsChange({ ...fixOptions, preloadHeroImage: e.target.checked })}
              className="rounded border-slate-300 dark:border-slate-700 accent-emerald-600"
            />
            Preload hero image
          </label>
        </div>
      </div>

      {/* Realistic PageSpeed Insights note */}
      <div className="px-4 lg:px-6 py-2.5 bg-white dark:bg-[#111827] border-b border-slate-200 dark:border-slate-800 flex items-start gap-2 text-xs text-slate-600 dark:text-slate-400">
        <Info className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
        <p className="leading-relaxed">
          {fixOptions.disableBloggerCss || fixOptions.disableBloggerJs ? (
            <>
              <strong className="font-medium text-amber-700 dark:text-amber-400">Max 90+ Boost caution:</strong>{' '}
              Disabling <span className="font-mono">b:css</span> removes Blogger&apos;s blocking <span className="font-mono">bundle.css</span> and disabling <span className="font-mono">b:js</span> removes <span className="font-mono">widgets.js</span>. Always preview your blog layout, comments, and widgets after uploading the fixed XML (keep a backup first).
            </>
          ) : (
            <>
              <strong className="font-medium text-slate-800 dark:text-slate-200">Want 90+ overall?</strong>{' '}
              Switch to <strong>Max 90+ Boost</strong> above to also disable Blogger&apos;s blocking default CSS/JS bundles, normalize skipped heading levels, add <span className="font-mono">all-head-content</span>, and preload your primary hero image.
            </>
          )}
        </p>
      </div>

      {!fixResult.hasChanges ? (
        <div className="max-w-3xl mx-auto px-6 py-16 text-center">
          <CheckCircle2 className="w-10 h-10 text-emerald-600 dark:text-emerald-400 mx-auto mb-3" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            No additional automatic changes pending
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Every enabled rule is already applied to <span className="font-mono">{fileName}</span>. You can toggle PageSpeed optimizations above or download the current XML.
          </p>
          <button
            type="button"
            onClick={onBackToEditor}
            className="mt-5 px-4 py-2 text-sm font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Back to Auditor
          </button>
        </div>
      ) : (
        <>
          {/* Applied Fixes List */}
          <div className="px-4 lg:px-6 py-3 bg-slate-50/70 dark:bg-[#0E1420] border-b border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap gap-x-6 gap-y-1.5 text-xs">
              {fixResult.changes.map((c) => (
                <div key={c.ruleId} className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                  <span className="font-medium">{c.label}</span>
                  <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">·</span>
                  <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">×{c.count}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Side-by-side Diff Grid */}
          <div className="overflow-x-auto bg-white dark:bg-[#0B0F17]">
            <table className="w-full border-collapse font-mono text-[12px] leading-[22px] table-fixed min-w-[780px]">
              <colgroup>
                <col className="w-12" />
                <col className="w-[calc(50%-3rem)]" />
                <col className="w-12" />
                <col className="w-[calc(50%-3rem)]" />
              </colgroup>
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111827] text-left font-sans text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="px-2 py-2 border-r border-slate-200 dark:border-slate-800 text-right">#</th>
                  <th className="px-3 py-2 border-r border-slate-200 dark:border-slate-800">
                    Original ({fileName})
                  </th>
                  <th className="px-2 py-2 border-r border-slate-200 dark:border-slate-800 text-right">#</th>
                  <th className="px-3 py-2">
                    Optimized ({buildFixedFilename(fileName)})
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-900/70">
                {visibleRows.map((row, idx) => {
                  const leftBg =
                    row.type === 'removed' || row.type === 'modified'
                      ? 'bg-red-50/90 dark:bg-red-950/30 text-red-950 dark:text-red-100'
                      : 'text-slate-700 dark:text-slate-300';
                  const rightBg =
                    row.type === 'added' || row.type === 'modified'
                      ? 'bg-emerald-50/90 dark:bg-emerald-950/30 text-emerald-950 dark:text-emerald-100'
                      : 'text-slate-700 dark:text-slate-300';

                  return (
                    <tr key={idx}>
                      <td className={`px-2 py-0.5 text-right select-none border-r border-slate-200 dark:border-slate-800 tabular-nums text-slate-400 dark:text-slate-600 ${row.type === 'removed' || row.type === 'modified' ? 'bg-red-100/60 dark:bg-red-950/50 text-red-700 dark:text-red-400' : 'bg-slate-50/50 dark:bg-[#0E1420]'}`}>
                        {row.leftLineNumber ?? ''}
                      </td>
                      <td className={`px-3 py-0.5 border-r border-slate-200 dark:border-slate-800 whitespace-pre overflow-x-auto ${leftBg}`}>
                        {row.type === 'removed' || row.type === 'modified' ? `- ${row.leftContent}` : `  ${row.leftContent}`}
                      </td>
                      <td className={`px-2 py-0.5 text-right select-none border-r border-slate-200 dark:border-slate-800 tabular-nums text-slate-400 dark:text-slate-600 ${row.type === 'added' || row.type === 'modified' ? 'bg-emerald-100/60 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400' : 'bg-slate-50/50 dark:bg-[#0E1420]'}`}>
                        {row.rightLineNumber ?? ''}
                      </td>
                      <td className={`px-3 py-0.5 whitespace-pre overflow-x-auto ${rightBg}`}>
                        {row.type === 'added' || row.type === 'modified' ? `+ ${row.rightContent}` : `  ${row.rightContent}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
