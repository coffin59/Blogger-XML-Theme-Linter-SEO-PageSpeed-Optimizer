# Contributing to blogger-xml-auditor

Thank you for helping make Blogger theme development safer and faster.

## Development Workflow

1. Fork the repository and create a feature branch:
   ```bash
   git checkout -b feat/add-my-audit-rule
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run the unit tests and type-checker:
   ```bash
   npm test
   npm run lint
   ```

## Design Principles

- **Zero Runtime Dependencies**: Everything inside `src/core/` must stay pure TypeScript compatible with both Node.js and modern browsers (no `fs`, `path`, or `DOMParser` dependencies in `src/core/`).
- **Preserve Blogger Syntax**: Safe fixer transformations must never strip or alter `<b:section>`, `<b:widget>`, `<b:includable>`, `b:if`, `b:loop`, `data:*`, `expr:*`, or `<![CDATA[...]]>` blocks.
- **Exact Coordinates**: Every new parser or auditor rule must report accurate 1-based `line` and `column` positions.
- **Idempotence**: Running `fixBloggerXml(fixBloggerXml(xml).fixedXml)` must always report `hasChanges: false` and `totalFixes: 0`.

## Adding a New Audit Rule

1. Implement detection in `src/core/xmlParser.ts` (strict XML/Blogger structure) or `src/core/auditor.ts` (SEO, Accessibility, Core Web Vitals).
2. If the rule sets `fixable: true`, implement its corresponding safe surgical transform in `src/core/fixer.ts`.
3. Add positive, negative, and idempotence assertions in `src/core/auditor.test.ts`.
4. Submit a pull request describing the Blogger theme issue, rule ID, and expected behavior.
