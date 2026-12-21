export type Severity = 'error' | 'warning' | 'info';

export type AuditCategory = 'xml' | 'seo' | 'accessibility' | 'vitals';

export interface AuditIssue {
  id: string;
  ruleId: string;
  category: AuditCategory;
  severity: Severity;
  title: string;
  message: string;
  line: number;
  column: number;
  snippet?: string;
  fixable: boolean;
  suggestion: string;
}

export interface BloggerElementInfo {
  tagName: string;
  attributes: Record<string, string>;
  line: number;
  column: number;
  startIndex: number;
  endIndex: number;
  selfClosing: boolean;
  parentTag?: string;
  inHead?: boolean;
}

export interface BloggerStats {
  sections: number;
  widgets: number;
  includables: number;
  exprAttributes: number;
  skinBlocks: number;
  images: number;
  scripts: number;
  links: number;
  headings: number;
  lines: number;
  bytes: number;
  hasDoctype: boolean;
  hasXmlDeclaration: boolean;
  hasBloggerNamespace: boolean;
}

export interface CategoryScores {
  overall: number;
  xml: number;
  seo: number;
  accessibility: number;
  vitals: number;
}

export interface AuditSummary {
  total: number;
  errors: number;
  warnings: number;
  info: number;
  fixable: number;
  isValidXml: boolean;
}

export interface AuditResult {
  issues: AuditIssue[];
  scores: CategoryScores;
  summary: AuditSummary;
  stats: BloggerStats;
  auditedAt: string;
}

export interface FixChange {
  ruleId: string;
  label: string;
  count: number;
  description: string;
}

export type FixMode = 'safe' | 'pagespeed' | 'max';

export interface FixOptions {
  /** Convert render-blocking external CSS (Google Fonts, CDNs) to non-blocking media="print" onload="this.media='all'" with <noscript> fallback. */
  asyncCss?: boolean;
  /** Safely minify plain CSS whitespace and comments inside <b:skin> while preserving Blogger <Variable> and <Group> definitions. */
  minifySkinCss?: boolean;
  /** Add defer='defer' to render-blocking external scripts found inside <body> (not just <head>). */
  deferBodyScripts?: boolean;
  /** Add b:css='false' to <html> to stop Blogger from injecting render-blocking default bundle.css. */
  disableBloggerCss?: boolean;
  /** Add b:js='false' to <html> to stop Blogger from injecting default widgets.js. */
  disableBloggerJs?: boolean;
  /** Insert <b:include data='blog' name='all-head-content'/> inside <head> if missing. */
  addAllHeadContent?: boolean;
  /** Normalize skipped heading levels (e.g. h1 -> h3 becomes h1 -> h2) on matched heading tags. */
  fixHeadingHierarchy?: boolean;
  /** Preload the first static hero <img> inside <head> with fetchpriority='high'. */
  preloadHeroImage?: boolean;
}

export interface FixResult {
  originalXml: string;
  fixedXml: string;
  changes: FixChange[];
  totalFixes: number;
  hasChanges: boolean;
}

export interface DiffRow {
  type: 'equal' | 'added' | 'removed' | 'modified';
  leftLineNumber: number | null;
  rightLineNumber: number | null;
  leftContent: string;
  rightContent: string;
}

export interface DiffResult {
  rows: DiffRow[];
  stats: {
    added: number;
    removed: number;
    modified: number;
    unchanged: number;
  };
}

export interface SampleTheme {
  id: string;
  name: string;
  description: string;
  xml: string;
}
