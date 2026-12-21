import { useState } from 'react';
import { FileText, Copy, Check, Download } from 'lucide-react';
import { REPO_FILES } from '../data/repoFiles';
import { copyToClipboard, downloadTextFile } from '../utils/download';

export function RepoFilesView() {
  const [selectedPath, setSelectedPath] = useState(REPO_FILES[0].path);
  const [copied, setCopied] = useState(false);

  const activeFile = REPO_FILES.find((f) => f.path === selectedPath) ?? REPO_FILES[0];

  const handleCopy = async () => {
    if (await copyToClipboard(activeFile.content)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 lg:px-6 py-6">
      <div className="mb-5">
        <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Open-Source Repository Files
        </h1>
        <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
          Ready to publish on GitHub and npm. Every file shown here is bundled in the project root.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-[#111827]">
        {/* File List Sidebar */}
        <nav aria-label="Repository files" className="border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1420] divide-y divide-slate-200/70 dark:divide-slate-800/70">
          {REPO_FILES.map((file) => {
            const isSelected = file.path === activeFile.path;
            return (
              <button
                key={file.path}
                type="button"
                onClick={() => {
                  setSelectedPath(file.path);
                  setCopied(false);
                }}
                className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-white dark:bg-[#111827] text-blue-700 dark:text-blue-400'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900/50'
                }`}
              >
                <div className="flex items-center gap-2 font-mono text-xs font-medium">
                  <FileText className="w-3.5 h-3.5 shrink-0 opacity-75" aria-hidden="true" />
                  <span className="truncate">{file.path}</span>
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                  {file.description}
                </p>
              </button>
            );
          })}
        </nav>

        {/* File Content Viewer */}
        <div className="flex flex-col min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#111827]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                {activeFile.path}
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                {activeFile.content.split('\n').length} lines
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() => downloadTextFile(activeFile.content, activeFile.downloadName, activeFile.mimeType)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Download
              </button>
            </div>
          </div>

          <pre
            className={`code-scroll max-h-[600px] overflow-auto p-4 font-mono text-xs leading-relaxed text-slate-800 dark:text-slate-200 bg-white dark:bg-[#0B0F17] ${
              activeFile.language === 'markdown' || activeFile.language === 'text'
                ? 'whitespace-pre-wrap break-words'
                : 'whitespace-pre'
            }`}
          >
            <code>{activeFile.content}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}
