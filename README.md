# blogger-xml-auditor

[![CI](https://github.com/example/blogger-xml-auditor/actions/workflows/ci.yml/badge.svg)](https://github.com/example/blogger-xml-auditor/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/blogger-xml-auditor.svg)](https://www.npmjs.com/package/blogger-xml-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D18-16a34a.svg)](https://nodejs.org/)

Zero-dependency, browser + Node.js compatible XML linter, SEO/Accessibility/Core Web Vitals auditor, and one-click safe fixer built specifically for Google Blogger theme templates.

## Why blogger-xml-auditor?

Standard HTML/XML linters either reject Blogger namespaces (`b:section`, `b:widget`, `b:includable`, `expr:`) or choke on `<b:skin><![CDATA[...]]></b:skin>`. `blogger-xml-auditor` parses strict XML 1.0 + Blogger syntax with exact 1-based line and column numbers, catching the real `SAXParseException` errors Blogger raises on upload without touching valid CDATA CSS or JavaScript.

## Features

- **Strict Blogger XML Validator**: Catches unclosed tags, unclosed HTML void tags (`<br>`, `<img>`, `<meta>`, `<link>`), unescaped `&` outside CDATA/entities, malformed or nested `<a>` tags, duplicate attributes, duplicate `<b:widget>` / `<b:section>` IDs, and misplaced widgets.
- **SEO Auditor**: Checks `<title>`, conditional Blogger meta description, viewport, canonical URL, Open Graph (`og:*`), Twitter Cards (`twitter:*`), `all-head-content` include, and `<h1>`–`<h6>` heading hierarchy.
- **Accessibility Auditor**: Checks `lang` on `<html>`, missing `alt` / `expr:alt` attributes, empty links, unsafe `target="_blank"` anchors missing `rel="noopener noreferrer"`, and missing `<iframe>` titles.
- **Core Web Vitals Auditor**: Flags render-blocking external `<script>` tags in `<head>`, missing `loading="lazy"` and `decoding="async"`, missing `width`/`height` dimensions, missing Google Fonts `preconnect` hints, and oversized `<b:skin>` stylesheets.
- **One-Click Safe Fixer**: Surgically fixes safe XML, SEO, A11y, and performance issues without stripping or corrupting Blogger tags, expressions, or `<![CDATA[...]]>` blocks. Idempotent by design.
- **Reports & Side-by-Side Diff**: LCS-based diff viewer, downloadable fixed `.xml`, and exportable JSON / Markdown audit reports.

## Quick Start (CLI)

```bash
# Run directly with npx
npx blogger-xml-auditor theme.xml

# Output a Markdown or JSON report
npx blogger-xml-auditor theme.xml --format markdown > AUDIT.md
npx blogger-xml-auditor theme.xml --format json > audit.json

# Auto-fix safe issues and write to a new file
npx blogger-xml-auditor theme.xml --fix --out theme.fixed.xml

# Strict mode for CI (fail on warnings as well as errors)
npx blogger-xml-auditor theme.xml --strict
```

## Programmatic Usage (Node.js & Browser)

```ts
import {
  auditBloggerXml,
  fixBloggerXml,
  computeLineDiff,
  generateMarkdownReport,
} from 'blogger-xml-auditor';

const audit = auditBloggerXml(xmlString);
console.log(audit.scores); // { overall, xml, seo, accessibility, vitals }
console.log(audit.issues); // Exact line, column, ruleId, severity, suggestion

const fixed = fixBloggerXml(xmlString);
console.log(fixed.totalFixes, fixed.changes);

const diff = computeLineDiff(xmlString, fixed.fixedXml);
const markdown = generateMarkdownReport(audit, 'theme.xml', fixed);
```

## GitHub Actions CI Snippet

Add this workflow to `.github/workflows/blogger-audit.yml` to validate every theme pull request:

```yaml
name: Audit Blogger Theme

on:
  pull_request:
    paths:
      - '**.xml'

jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - name: Run blogger-xml-auditor
        run: npx blogger-xml-auditor theme.xml --format markdown > audit-report.md
      - name: Upload report
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: blogger-audit-report
          path: audit-report.md
```

## Local Development

```bash
npm install
npm test        # Run node:test suite for parser, auditor, fixer, diff & reporters
npm run lint    # Type-check with TypeScript
npm run dev     # Start interactive web workbench on http://localhost:3000
npm run build   # Build production web preview
```

## Contributing

Contributions are welcome! See [CONTRIBUTING.md](./CONTRIBUTING.md) for guidelines on adding audit rules, safe-fixer transforms, and regression tests.

## License

[MIT](./LICENSE)
