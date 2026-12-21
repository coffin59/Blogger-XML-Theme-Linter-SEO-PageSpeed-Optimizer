export { parseBloggerXml, getLineCol, getLineSnippet } from './xmlParser';
export { auditBloggerXml } from './auditor';
export { fixBloggerXml, getFixOptionsForMode } from './fixer';
export { computeLineDiff } from './diff';
export { generateJsonReport, generateMarkdownReport } from './reporter';
export { SAMPLE_THEMES } from './samples';
export type {
  Severity,
  AuditCategory,
  AuditIssue,
  BloggerElementInfo,
  BloggerStats,
  CategoryScores,
  AuditSummary,
  AuditResult,
  FixChange,
  FixMode,
  FixOptions,
  FixResult,
  DiffRow,
  DiffResult,
  SampleTheme,
} from './types';
