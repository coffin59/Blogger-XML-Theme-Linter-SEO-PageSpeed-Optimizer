import { useMemo, useState } from 'react';
import { Copy, Check, Download, Terminal } from 'lucide-react';
import { generateJsonReport, generateMarkdownReport, type AuditResult, type FixResult } from '../core';
import { copyToClipboard, downloadTextFile } from '../utils/download';

interface ReportsViewProps {
  fileName: string;
  audit: AuditResult;
  fixResult: FixResult;
}

const CLI_SNIPPET = `# Audit a Blogger theme locally
npx blogger-xml-auditor theme.xml

# Export Markdown or JSON audit report
npx blogger-xml-auditor theme.xml --format markdown > audit-report.md
npx blogger-xml-auditor theme.xml --format json > audit-report.json

# Auto-fix safe issues and write to a new file
npx blogger-xml-auditor theme.xml --fix --out theme.fixed.xml

# Strict CI mode (exit code 1 on warnings or errors)
npx blogger-xml-auditor theme.xml --strict`;

const GHA_SNIPPET = `name: Audit Blogger Theme
on:
  pull_request:
    paths: ['**.xml']

jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npx blogger-xml-auditor theme.xml --format markdown > audit-report.md
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: blogger-audit-report
          path: audit-report.md`;

export function ReportsView({ fileName, audit, fixResult }: ReportsViewProps) {
  const [format, setFormat] = useState<'markdown' | 'json'>('markdown');
  const [copiedReport, setCopiedReport] = useState(false);
  const [copiedCli, setCopiedCli] = useState(false);
  const [copiedGha, setCopiedGha] = useState(false);

  const reportContent = useMemo(() => {
    const activeFix = fixResult.hasChanges ? fixResult : undefined;
    return format === 'markdown'
      ? generateMarkdownReport(audit, fileName, activeFix)
      : generateJsonReport(audit, fileName, activeFix);
  }, [audit, fileName, fixResult, format]);

  const baseName = fileName.replace(/\.xml$/i, '') || 'theme';

  const handleCopyReport = async () => {
    if (await copyToClipboard(reportContent)) {
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 1800);
    }
  };

  const handleDownloadReport = () => {
    if (format === 'markdown') {
      downloadTextFile(reportContent, `${baseName}.audit.md`, 'text/markdown;charset=utf-8');
    } else {
      downloadTextFile(reportContent, `${baseName}.audit.json`, 'application/json;charset=utf-8');
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 lg:px-6 py-6 space-y-8">
      {/* Exportable Report Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Exportable Audit Reports
            </h1>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              Download structured Markdown or JSON reports for pull requests, documentation, and CI artifacts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div role="tablist" aria-label="Report format" className="flex items-center gap-1 p-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800/80">
              <button
                type="button"
                role="tab"
                aria-selected={format === 'markdown'}
                onClick={() => setFormat('markdown')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                  format === 'markdown'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Markdown (.md)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={format === 'json'}
                onClick={() => setFormat('json')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                  format === 'json'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                JSON (.json)
              </button>
            </div>

            <button
              type="button"
              onClick={handleCopyReport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {copiedReport ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
              {copiedReport ? 'Copied' : 'Copy report'}
            </button>

            <button
              type="button"
              onClick={handleDownloadReport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-700 text-white transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Download .{format === 'markdown' ? 'md' : 'json'}
            </button>
          </div>
        </div>

        <pre className="code-scroll max-h-[420px] overflow-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] p-4 font-mono text-xs leading-relaxed text-slate-800 dark:text-slate-200">
          <code>{reportContent}</code>
        </pre>
      </section>

      {/* CLI & GitHub Action Snippets */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Terminal className="w-4 h-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              Node.js CLI Usage
            </h2>
            <button
              type="button"
              onClick={async () => {
                if (await copyToClipboard(CLI_SNIPPET)) {
                  setCopiedCli(true);
                  setTimeout(() => setCopiedCli(false), 1800);
                }
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              {copiedCli ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
              {copiedCli ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="code-scroll overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-900 dark:bg-[#0E1420] p-4 font-mono text-xs leading-relaxed text-slate-100">
            <code>{CLI_SNIPPET}</code>
          </pre>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              GitHub Actions Snippet
            </h2>
            <button
              type="button"
              onClick={async () => {
                if (await copyToClipboard(GHA_SNIPPET)) {
                  setCopiedGha(true);
                  setTimeout(() => setCopiedGha(false), 1800);
                }
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              {copiedGha ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
              {copiedGha ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="code-scroll overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-900 dark:bg-[#0E1420] p-4 font-mono text-xs leading-relaxed text-slate-100">
            <code>{GHA_SNIPPET}</code>
          </pre>
        </div>
      </section>
    </div>
  );
}
