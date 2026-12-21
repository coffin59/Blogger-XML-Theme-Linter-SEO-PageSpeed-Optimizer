#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { auditBloggerXml, fixBloggerXml, getFixOptionsForMode, generateJsonReport, generateMarkdownReport } from '../core';

interface CliOptions {
  filePath?: string;
  fix: boolean;
  pagespeed: boolean;
  maxBoost: boolean;
  write: boolean;
  outPath?: string;
  format: 'text' | 'json' | 'markdown';
  strict: boolean;
}

function parseArgs(argv: string[]): CliOptions {
  const opts: CliOptions = { fix: false, pagespeed: false, maxBoost: false, write: false, format: 'text', strict: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--fix') opts.fix = true;
    else if (arg === '--pagespeed') {
      opts.fix = true;
      opts.pagespeed = true;
    } else if (arg === '--max-boost') {
      opts.fix = true;
      opts.maxBoost = true;
    } else if (arg === '--write' || arg === '-w') opts.write = true;
    else if (arg === '--strict') opts.strict = true;
    else if (arg === '--out' || arg === '-o') opts.outPath = argv[++i];
    else if (arg === '--format' || arg === '-f') {
      const val = argv[++i];
      if (val === 'json' || val === 'markdown' || val === 'text') opts.format = val;
    } else if (arg === '--help' || arg === '-h') {
      printHelp();
      process.exit(0);
    } else if (!arg.startsWith('-')) {
      opts.filePath = arg;
    }
  }
  return opts;
}

function printHelp() {
  console.log(`blogger-xml-auditor — Strict XML linter, SEO/A11y/CWV auditor & safe fixer for Google Blogger themes

Usage:
  blogger-xml-auditor <theme.xml> [options]

Options:
  --fix                Run one-click safe fixer on the theme
  --pagespeed          Enable PageSpeed Boost (async CSS, defer body scripts, minify <b:skin>)
  --max-boost          Enable Max 90+ Boost (adds b:css='false', b:js='false', all-head-content, heading fixes, hero preload)
  --write, -w          Overwrite the input file with the fixed XML
  --out, -o <file>     Write fixed XML output to a separate file
  --format, -f <type>  Output format: text | json | markdown (default: text)
  --strict             Exit with code 1 if any warning or error is found
  --help, -h           Show this help text
`);
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.filePath) {
    printHelp();
    process.exit(1);
  }

  const resolved = path.resolve(process.cwd(), opts.filePath);
  if (!fs.existsSync(resolved)) {
    console.error(`Error: File not found: ${resolved}`);
    process.exit(1);
  }

  const fileName = path.basename(resolved);
  const originalXml = fs.readFileSync(resolved, 'utf8');
  let activeXml = originalXml;
  let fixResult;

  if (opts.fix) {
    const mode = opts.maxBoost ? 'max' : opts.pagespeed ? 'pagespeed' : 'safe';
    fixResult = fixBloggerXml(originalXml, getFixOptionsForMode(mode));
    activeXml = fixResult.fixedXml;
    if (opts.outPath) {
      const outResolved = path.resolve(process.cwd(), opts.outPath);
      fs.writeFileSync(outResolved, activeXml, 'utf8');
    } else if (opts.write && fixResult.hasChanges) {
      fs.writeFileSync(resolved, activeXml, 'utf8');
    }
  }

  const audit = auditBloggerXml(activeXml);

  if (opts.format === 'json') {
    console.log(generateJsonReport(audit, fileName, fixResult));
  } else if (opts.format === 'markdown') {
    console.log(generateMarkdownReport(audit, fileName, fixResult));
  } else {
    console.log(`\nblogger-xml-auditor report for ${fileName}`);
    console.log(`Scores: Overall ${audit.scores.overall} | XML ${audit.scores.xml} | SEO ${audit.scores.seo} | A11y ${audit.scores.accessibility} | Vitals ${audit.scores.vitals}`);
    if (fixResult?.hasChanges) {
      console.log(`Safe Fixer applied ${fixResult.totalFixes} fix(es).`);
    }
    if (audit.issues.length === 0) {
      console.log('No issues detected.');
    } else {
      for (const issue of audit.issues) {
        const tag = issue.severity.toUpperCase().padEnd(7);
        console.log(`  [${tag}] L${issue.line}:C${issue.column} (${issue.ruleId}) ${issue.title}`);
      }
    }
    console.log(`\nTotal: ${audit.summary.errors} error(s), ${audit.summary.warnings} warning(s), ${audit.summary.info} info`);
  }

  const failed = opts.strict ? audit.summary.errors > 0 || audit.summary.warnings > 0 : audit.summary.errors > 0;
  process.exit(failed ? 1 : 0);
}

main();
