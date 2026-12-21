/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import { Sun, Moon, Wrench, Download } from 'lucide-react';
import {
  SAMPLE_THEMES,
  auditBloggerXml,
  fixBloggerXml,
  getFixOptionsForMode,
  type AuditIssue,
  type FixOptions,
} from './core';
import { MetricsStrip } from './components/MetricsStrip';
import { XmlEditorPane } from './components/XmlEditorPane';
import { FindingsPane } from './components/FindingsPane';
import { DiffPreviewView } from './components/DiffPreviewView';
import { ReportsView } from './components/ReportsView';
import { RepoFilesView } from './components/RepoFilesView';
import { buildFixedFilename, downloadTextFile } from './utils/download';

type ActiveView = 'auditor' | 'diff' | 'reports' | 'repo';

const THEME_STORAGE_KEY = 'blogger-xml-auditor-theme';

function getInitialDarkMode(): boolean {
  if (typeof window === 'undefined') return false;
  const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (saved === 'dark') return true;
  if (saved === 'light') return false;
  return false;
}

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(getInitialDarkMode);
  const [activeView, setActiveView] = useState<ActiveView>('auditor');
  const [selectedSampleId, setSelectedSampleId] = useState<string>(SAMPLE_THEMES[0].id);
  const [fileName, setFileName] = useState<string>('editorial-theme.xml');
  const [originalXml, setOriginalXml] = useState<string>(SAMPLE_THEMES[0].xml);
  const [xml, setXml] = useState<string>(SAMPLE_THEMES[0].xml);
  const [activeLine, setActiveLine] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [fixOptions, setFixOptions] = useState<FixOptions>(() => getFixOptionsForMode('pagespeed'));

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    } else {
      root.classList.remove('dark');
      window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
    }
  }, [darkMode]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 3200);
    return () => clearTimeout(timer);
  }, [notice]);

  const audit = useMemo(() => auditBloggerXml(xml), [xml]);
  const fixResult = useMemo(() => fixBloggerXml(xml, fixOptions), [xml, fixOptions]);
  const isModified = xml !== originalXml;

  const handleLoadSample = (sampleId: string) => {
    const sample = SAMPLE_THEMES.find((t) => t.id === sampleId);
    if (!sample) return;
    setSelectedSampleId(sample.id);
    setFileName(`${sample.id}.xml`);
    setOriginalXml(sample.xml);
    setXml(sample.xml);
    setActiveLine(null);
    setActiveView('auditor');
  };

  const handleFileLoaded = (name: string, content: string) => {
    setSelectedSampleId('custom');
    setFileName(name);
    setOriginalXml(content);
    setXml(content);
    setActiveLine(null);
    setActiveView('auditor');
    setNotice(`Loaded ${name} for local auditing.`);
  };

  const handleSelectIssue = (issue: AuditIssue) => {
    setActiveLine(issue.line);
  };

  const handleSafeFixCta = () => {
    setActiveView('diff');
  };

  const handleApplyFixed = () => {
    if (!fixResult.hasChanges) return;
    const applied = fixResult.totalFixes;
    setXml(fixResult.fixedXml);
    setActiveLine(null);
    setActiveView('auditor');
    setNotice(`Applied ${applied} safe fix${applied === 1 ? '' : 'es'} while preserving Blogger XML tags.`);
  };

  const handleReset = () => {
    setXml(originalXml);
    setActiveLine(null);
    setNotice('Reset XML editor to the original loaded theme.');
  };

  const handleDownloadCurrent = () => {
    const targetXml = fixResult.hasChanges ? fixResult.fixedXml : xml;
    downloadTextFile(targetXml, buildFixedFilename(fileName), 'application/xml;charset=utf-8');
  };

  const navItems: Array<{ id: ActiveView; label: string }> = [
    { id: 'auditor', label: 'Auditor' },
    { id: 'diff', label: 'Diff Preview' },
    { id: 'reports', label: 'Reports' },
    { id: 'repo', label: 'Repo Files' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#0B0F17] dark:text-slate-100">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 h-14 px-4 lg:px-6 flex items-center justify-between gap-8 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-sm">
        {/* Zone 1: Single text wordmark */}
        <button
          type="button"
          onClick={() => setActiveView('auditor')}
          className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
        >
          blogger-xml-auditor
        </button>

        {/* Zone 2: 4 clean single-line navigation links */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6 text-sm font-medium">
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'border-blue-600 dark:border-blue-400 text-slate-900 dark:text-slate-100'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action button */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleSafeFixCta}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
            {audit.summary.fixable > 0 ? `Safe Fix (${audit.summary.fixable})` : 'Safe Fix'}
          </button>
        </div>
      </header>

      {/* Mobile Navigation Tabs */}
      <nav
        aria-label="Mobile navigation"
        className="flex md:hidden items-center gap-1 px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-x-auto"
      >
        {navItems.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveView(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Workspace Controls Toolbar */}
      <div className="px-4 lg:px-6 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1420] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <label htmlFor="sample-theme-select" className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap shrink-0">
            Theme preset
          </label>
          <select
            id="sample-theme-select"
            value={selectedSampleId}
            onChange={(e) => handleLoadSample(e.target.value)}
            className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer max-w-[260px]"
          >
            {SAMPLE_THEMES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
            {selectedSampleId === 'custom' && (
              <option value="custom">Uploaded: {fileName}</option>
            )}
          </select>

          {notice && (
            <span
              role="status"
              className="text-xs font-medium text-emerald-700 dark:text-emerald-400 truncate"
            >
              {notice}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadCurrent}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            {fixResult.hasChanges ? 'Download fixed .xml' : 'Download .xml'}
          </button>

          <button
            type="button"
            onClick={() => setDarkMode((prev) => !prev)}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {darkMode ? (
              <>
                <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                Light
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                Dark
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Content Viewport */}
      <main className="flex-1 flex flex-col min-w-0">
        {activeView === 'auditor' && (
          <>
            <MetricsStrip audit={audit} />
            <div className="flex-1 grid grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] min-w-0">
              <XmlEditorPane
                fileName={fileName}
                xml={xml}
                onXmlChange={setXml}
                onFileLoaded={handleFileLoaded}
                onReset={handleReset}
                issues={audit.issues}
                activeLine={activeLine}
                onClearActiveLine={() => setActiveLine(null)}
                isModified={isModified}
              />
              <FindingsPane
                issues={audit.issues}
                activeLine={activeLine}
                onSelectIssue={handleSelectIssue}
                onRunSafeFix={handleSafeFixCta}
                fixableCount={audit.summary.fixable}
              />
            </div>
          </>
        )}

        {activeView === 'diff' && (
          <DiffPreviewView
            fileName={fileName}
            beforeAudit={audit}
            fixResult={fixResult}
            fixOptions={fixOptions}
            onFixOptionsChange={setFixOptions}
            onApplyFixed={handleApplyFixed}
            onBackToEditor={() => setActiveView('auditor')}
          />
        )}

        {activeView === 'reports' && (
          <ReportsView
            fileName={fileName}
            audit={audit}
            fixResult={fixResult}
          />
        )}

        {activeView === 'repo' && <RepoFilesView />}
      </main>

      {/* Quiet Footer */}
      <footer className="px-4 lg:px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span>blogger-xml-auditor · MIT License · Local browser processing</span>
        <span>Supports b:section, b:widget, b:includable, expr: attributes, and b:skin CDATA</span>
      </footer>
    </div>
  );
}
