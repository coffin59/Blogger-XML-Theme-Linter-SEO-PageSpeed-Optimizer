import { useRef, useState, useMemo, useEffect, type DragEvent, type ChangeEvent } from 'react';
import { Upload, RotateCcw, Copy, Check, FileCode2 } from 'lucide-react';
import type { AuditIssue, Severity } from '../core';
import { copyToClipboard } from '../utils/download';

interface XmlEditorPaneProps {
  fileName: string;
  xml: string;
  onXmlChange: (value: string) => void;
  onFileLoaded: (name: string, content: string) => void;
  onReset: () => void;
  issues: AuditIssue[];
  activeLine: number | null;
  onClearActiveLine: () => void;
  isModified: boolean;
}

export function XmlEditorPane({
  fileName,
  xml,
  onXmlChange,
  onFileLoaded,
  onReset,
  issues,
  activeLine,
  onClearActiveLine,
  isModified,
}: XmlEditorPaneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [copied, setCopied] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);

  const lines = useMemo(() => xml.split(/\r\n|\n|\r/), [xml]);

  const lineSeverityMap = useMemo(() => {
    const map = new Map<number, Severity>();
    for (const issue of issues) {
      const current = map.get(issue.line);
      if (
        !current ||
        (issue.severity === 'error') ||
        (issue.severity === 'warning' && current === 'info')
      ) {
        map.set(issue.line, issue.severity);
      }
    }
    return map;
  }, [issues]);

  // Jump scroll when user clicks an issue line
  useEffect(() => {
    if (!activeLine || !textareaRef.current) return;
    const lineHeight = 22;
    const targetTop = Math.max(0, (activeLine - 4) * lineHeight);
    textareaRef.current.scrollTo({ top: targetTop, behavior: 'smooth' });
    if (gutterRef.current) {
      gutterRef.current.scrollTop = targetTop;
    }
    // Select the target line subtly without stealing scroll wildly
    const prevLines = lines.slice(0, activeLine - 1);
    const startIdx = prevLines.reduce((acc, l) => acc + l.length + 1, 0);
    const endIdx = startIdx + (lines[activeLine - 1]?.length ?? 0);
    textareaRef.current.setSelectionRange(startIdx, endIdx);
  }, [activeLine, lines]);

  const handleScrollSync = () => {
    if (textareaRef.current && gutterRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const readFile = (file: File) => {
    setUploadError(null);
    if (!file.name.toLowerCase().endsWith('.xml') && !file.type.includes('xml') && !file.type.includes('text')) {
      setUploadError('Please drop or choose a .xml Blogger theme file.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      if (!text.trim()) {
        setUploadError('The selected file is empty.');
        return;
      }
      onFileLoaded(file.name, text);
    };
    reader.onerror = () => {
      setUploadError('Failed to read the selected file.');
    };
    reader.readAsText(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) readFile(file);
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) readFile(file);
    e.target.value = '';
  };

  const handleCopy = async () => {
    const ok = await copyToClipboard(xml);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div
      className="relative flex flex-col min-w-0 bg-white dark:bg-[#0E1420] border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsDragging(false);
        }
      }}
      onDrop={handleDrop}
    >
      {/* Editor Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#111827]">
        <div className="flex items-center gap-2 min-w-0">
          <FileCode2 className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
          <span className="font-mono text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
            {fileName}
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap shrink-0">
            {lines.length} lines
          </span>
          {isModified && (
            <>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
              <span className="text-xs font-medium text-blue-700 dark:text-blue-400 whitespace-nowrap shrink-0">
                Modified
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xml,text/xml,application/xml"
            onChange={handleFileInput}
            className="hidden"
            aria-label="Upload Blogger XML file"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            Upload .xml
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          {isModified && (
            <button
              type="button"
              onClick={onReset}
              aria-label="Reset XML to original"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset
            </button>
          )}
        </div>
      </div>

      {uploadError && (
        <div
          role="alert"
          className="px-4 py-2 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border-b border-red-200 dark:border-red-900/60"
        >
          {uploadError}
        </div>
      )}

      {/* Code Editor with synced line number gutter */}
      <div className="relative flex flex-1 min-h-[460px] lg:h-[calc(100vh-270px)] lg:min-h-[520px] overflow-hidden">
        {/* Gutter */}
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-14 shrink-0 overflow-hidden select-none border-r border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#0B101B] py-3 text-right font-mono text-xs tabular-nums"
        >
          {lines.map((_, idx) => {
            const lineNum = idx + 1;
            const sev = lineSeverityMap.get(lineNum);
            const isActive = activeLine === lineNum;
            return (
              <div
                key={lineNum}
                className={`h-[22px] leading-[22px] px-2 flex items-center justify-end gap-1.5 ${
                  isActive
                    ? 'bg-blue-100/80 dark:bg-blue-900/40 text-blue-800 dark:text-blue-200 font-semibold'
                    : sev === 'error'
                      ? 'bg-red-50 dark:bg-red-950/35 text-red-700 dark:text-red-400 font-semibold'
                      : sev === 'warning'
                        ? 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400'
                        : 'text-slate-400 dark:text-slate-600'
                }`}
              >
                {sev === 'error' && <span className="text-[10px] leading-none">×</span>}
                {sev === 'warning' && <span className="text-[10px] leading-none">!</span>}
                <span>{lineNum}</span>
              </div>
            );
          })}
        </div>

        {/* Textarea */}
        <textarea
          ref={textareaRef}
          value={xml}
          onChange={(e) => {
            onXmlChange(e.target.value);
            if (activeLine) onClearActiveLine();
          }}
          onScroll={handleScrollSync}
          spellCheck={false}
          wrap="off"
          aria-label="Blogger XML template source code"
          placeholder="Paste your Google Blogger XML template here or drag and drop a .xml file..."
          className="code-scroll flex-1 w-full h-full resize-none border-0 bg-transparent px-4 py-3 font-mono text-[13px] leading-[22px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 overflow-auto"
        />

        {/* Drag overlay */}
        {isDragging && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-blue-50/95 dark:bg-slate-950/90 border-2 border-dashed border-blue-500 dark:border-blue-400 m-2 rounded-lg pointer-events-none">
            <Upload className="w-8 h-8 text-blue-600 dark:text-blue-400 mb-2" aria-hidden="true" />
            <p className="text-sm font-semibold text-blue-900 dark:text-blue-100">
              Drop your Blogger .xml theme file
            </p>
            <p className="text-xs text-blue-700 dark:text-blue-300 mt-1">
              Audited locally in your browser — nothing is uploaded
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
