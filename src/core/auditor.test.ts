import test from 'node:test';
import assert from 'node:assert/strict';
import { auditBloggerXml } from './auditor';
import { fixBloggerXml } from './fixer';
import { computeLineDiff } from './diff';
import { generateJsonReport, generateMarkdownReport } from './reporter';
import { SAMPLE_THEMES } from './samples';

test('clean production Blogger theme passes XML, SEO, A11y, and Vitals with high score', () => {
  const clean = SAMPLE_THEMES.find((t) => t.id === 'clean-production')!;
  const result = auditBloggerXml(clean.xml);

  assert.equal(result.summary.isValidXml, true);
  assert.equal(result.summary.errors, 0);
  assert.equal(result.scores.xml, 100);
  assert.equal(result.scores.seo, 100);
  assert.equal(result.scores.accessibility, 100);
  assert.equal(result.scores.vitals, 100);
  assert.equal(result.scores.overall, 100);
  assert.ok(result.stats.sections >= 2);
  assert.ok(result.stats.widgets >= 2);
  assert.ok(result.stats.includables >= 2);
  assert.ok(result.stats.exprAttributes >= 5);
  assert.equal(result.stats.skinBlocks, 1);
});

test('catches real Blogger SAXParseException errors with exact line and column numbers', () => {
  const xml = [
    '<?xml version="1.0" encoding="UTF-8" ?>',
    '<html xmlns:b="http://www.google.com/2005/gml/b">',
    '<head><title>Test</title></head>',
    '<body>',
    '  <b:section id="s1">',
    '    <b:widget id="HTML1" type="HTML">',
    '      <b:includable id="main">',
    '        <p>Fish & Chips</p>',
    '        <br>',
    '        <a href="https://example.com/?a=1&b=2">Link</p>',
    '      </b:includable>',
    '    </b:widget>',
    '    <b:widget id="HTML1" type="HTML">',
    '      <b:includable id="main"><p>Dup</p></b:includable>',
    '    </b:widget>',
    '  </b:section>',
    '</body>',
    '</html>',
  ].join('\n');

  const result = auditBloggerXml(xml);
  assert.equal(result.summary.isValidXml, false);

  const ampIssues = result.issues.filter((i) => i.ruleId === 'xml-unescaped-ampersand');
  assert.equal(ampIssues.length, 2);
  assert.equal(ampIssues[0].line, 8);
  assert.equal(ampIssues[0].column, 17);
  assert.equal(ampIssues[1].line, 10);

  const voidIssue = result.issues.find((i) => i.ruleId === 'xml-unclosed-void-tag');
  assert.ok(voidIssue);
  assert.equal(voidIssue.line, 9);

  const anchorIssue = result.issues.find((i) => i.ruleId === 'xml-malformed-anchor');
  assert.ok(anchorIssue);
  assert.equal(anchorIssue.line, 10);

  const dupIssue = result.issues.find((i) => i.ruleId === 'blogger-duplicate-widget-id');
  assert.ok(dupIssue);
  assert.equal(dupIssue.line, 13);
});

test('ignores unescaped ampersands inside <b:skin><![CDATA[...]]></b:skin>', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8" ?>
<html lang="en" xmlns:b="http://www.google.com/2005/gml/b">
<head>
  <title>Test</title>
  <b:skin><![CDATA[
    /* A & B and ?x=1&y=2 must remain valid */
    .box::after { content: "R & D"; }
  ]]></b:skin>
</head>
<body><h1>Title</h1></body>
</html>`;

  const result = auditBloggerXml(xml);
  assert.equal(result.issues.filter((i) => i.ruleId === 'xml-unescaped-ampersand').length, 0);
  assert.equal(result.summary.isValidXml, true);
});

test('detects SEO, Accessibility, and Core Web Vitals issues accurately', () => {
  const flawed = SAMPLE_THEMES.find((t) => t.id === 'flawed-editorial')!;
  const result = auditBloggerXml(flawed.xml);

  const ruleIds = new Set(result.issues.map((i) => i.ruleId));
  assert.ok(ruleIds.has('seo-missing-meta-description'));
  assert.ok(ruleIds.has('seo-missing-og-tags'));
  assert.ok(ruleIds.has('seo-missing-twitter-cards'));
  assert.ok(ruleIds.has('seo-heading-skip'));
  assert.ok(ruleIds.has('a11y-img-missing-alt'));
  assert.ok(ruleIds.has('cwv-render-blocking-script'));
  assert.ok(ruleIds.has('cwv-img-missing-lazy'));
  assert.ok(ruleIds.has('cwv-missing-font-preconnect'));
  assert.ok(ruleIds.has('blogger-duplicate-widget-id'));
});

test('safe fixer resolves fixable issues, preserves Blogger tags & CDATA, and is idempotent', () => {
  const flawed = SAMPLE_THEMES.find((t) => t.id === 'flawed-editorial')!;
  const before = auditBloggerXml(flawed.xml);
  const fix = fixBloggerXml(flawed.xml);

  assert.equal(fix.hasChanges, true);
  assert.ok(fix.totalFixes >= 10);

  // Must preserve Blogger XML constructs and CDATA contents verbatim
  assert.ok(fix.fixedXml.includes('<b:section'));
  assert.ok(fix.fixedXml.includes('<b:widget'));
  assert.ok(fix.fixedXml.includes('<b:includable'));
  assert.ok(fix.fixedXml.includes("expr:href='data:blog.homepageUrl'"));
  assert.ok(fix.fixedXml.includes('.note::after { content: "A & B"; }'));

  // Re-audit should pass strict XML validation and dramatically improve scores
  const after = auditBloggerXml(fix.fixedXml);
  assert.equal(after.summary.isValidXml, true);
  assert.ok(after.scores.overall > before.scores.overall);
  assert.equal(after.issues.filter((i) => i.ruleId === 'xml-unescaped-ampersand').length, 0);
  assert.equal(after.issues.filter((i) => i.ruleId === 'blogger-duplicate-widget-id').length, 0);
  assert.equal(after.issues.filter((i) => i.ruleId === 'cwv-render-blocking-script').length, 0);
  assert.equal(after.issues.filter((i) => i.ruleId === 'a11y-img-missing-alt').length, 0);

  // Running fixer a second time should produce zero additional changes
  const secondFix = fixBloggerXml(fix.fixedXml);
  assert.equal(secondFix.hasChanges, false);
  assert.equal(secondFix.totalFixes, 0);
});

test('PageSpeed Boost fixes LCP lazy-load, display=swap, async CSS, body scripts, WebP -rw, and minifies b:skin while keeping Variable blocks', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8" ?>
<!DOCTYPE html>
<html b:css='false' b:js='false' lang='en' xmlns:b='http://www.google.com/2005/gml/b' xmlns:expr='http://www.google.com/2005/gml/expr'>
<head>
  <title><data:blog.pageTitle/></title>
  <link href='https://fonts.googleapis.com/css2?family=Inter:wght@400;600' rel='stylesheet'/>
  <b:skin><![CDATA[
    /* <Group description="Colors"><Variable name="keycolor" description="Main" type="color" default="#2563eb" value="#2563eb"/></Group> */
    /* Normal CSS comment to remove */
    body {
      margin: 0;
      padding: 16px;
    }
  ]]></b:skin>
</head>
<body>
  <main>
    <img src='https://blogger.googleusercontent.com/img/b/R29vZ2xl/abc/s1600/hero.jpg' loading='lazy' width='800' height='450' alt='Hero'/>
    <img src='https://blogger.googleusercontent.com/img/b/R29vZ2xl/abc/s0/footer.png' width='400' height='200' alt='Footer'/>
  </main>
  <script src='https://cdn.example.com/app.js'></script>
</body>
</html>`;

  const boostOpts = { asyncCss: true, minifySkinCss: true, deferBodyScripts: true };
  const before = auditBloggerXml(xml);
  assert.ok(before.issues.some((i) => i.ruleId === 'cwv-lcp-lazy-loaded'));
  assert.ok(before.issues.some((i) => i.ruleId === 'cwv-font-missing-display-swap'));
  assert.ok(before.issues.some((i) => i.ruleId === 'cwv-render-blocking-css'));
  assert.ok(before.issues.some((i) => i.ruleId === 'cwv-render-blocking-body-script'));
  assert.ok(before.issues.some((i) => i.ruleId === 'cwv-blogger-unoptimized-image-url'));

  const fix = fixBloggerXml(xml, boostOpts);
  assert.equal(fix.hasChanges, true);
  // First image must become eager + fetchpriority=high + WebP -rw
  assert.ok(fix.fixedXml.includes("s1600-rw/hero.jpg' loading='eager' width='800' height='450' alt='Hero' fetchpriority='high'"));
  // Second image must become lazy + decoding=async + WebP -rw
  assert.ok(fix.fixedXml.includes("s0-rw/footer.png' width='400' height='200' alt='Footer' loading='lazy' decoding='async'"));
  // Google Fonts must include display=swap and async print->all + noscript fallback
  assert.ok(fix.fixedXml.includes('display=swap'));
  assert.ok(fix.fixedXml.includes("media='print' onload=\"this.media='all'\""));
  assert.ok(fix.fixedXml.includes('<noscript><link'));
  // Body script must be deferred
  assert.ok(fix.fixedXml.includes("app.js' defer='defer'></script>"));
  // Blogger <Group>/<Variable> comment must be preserved while plain CSS comment is removed
  assert.ok(fix.fixedXml.includes('<Variable name="keycolor"'));
  assert.ok(!fix.fixedXml.includes('Normal CSS comment to remove'));
  assert.ok(fix.fixedXml.includes('body{margin:0;padding:16px}'));
  // dns-prefetch added for blogger.googleusercontent.com
  assert.ok(fix.fixedXml.includes("href='https://blogger.googleusercontent.com' rel='dns-prefetch'"));

  const after = auditBloggerXml(fix.fixedXml);
  assert.equal(after.summary.isValidXml, true);
  assert.ok(after.scores.vitals > before.scores.vitals);

  // Must remain strictly idempotent
  const secondFix = fixBloggerXml(fix.fixedXml, boostOpts);
  assert.equal(secondFix.hasChanges, false);
  assert.equal(secondFix.totalFixes, 0);
});

test('Max 90+ Boost lifts flawed editorial theme to 95+ overall, fixes heading skips, adds all-head-content and b:css/b:js=false, and is idempotent', async () => {
  const { getFixOptionsForMode } = await import('./fixer');
  const maxOpts = getFixOptionsForMode('max');
  const flawed = SAMPLE_THEMES.find((t) => t.id === 'flawed-editorial')!;
  const fix = fixBloggerXml(flawed.xml, maxOpts);
  assert.equal(fix.hasChanges, true);

  assert.ok(fix.fixedXml.includes("b:css='false'"));
  assert.ok(fix.fixedXml.includes("b:js='false'"));
  assert.ok(fix.fixedXml.includes("<b:include data='blog' name='all-head-content'/>"));
  assert.ok(fix.fixedXml.includes("<h2><a expr:href='data:post.url'><data:post.title/></a></h2>"));

  const after = auditBloggerXml(fix.fixedXml);
  assert.equal(after.summary.isValidXml, true);
  assert.equal(after.scores.xml, 100);
  assert.equal(after.scores.seo, 100);
  assert.equal(after.scores.accessibility, 100);
  assert.ok(after.scores.vitals >= 95, `Expected vitals >= 95, got ${after.scores.vitals}`);
  assert.ok(after.scores.overall >= 95, `Expected overall >= 95, got ${after.scores.overall}`);

  // Also test static hero preload
  const staticHeroXml = `<?xml version="1.0" encoding="UTF-8" ?>
<html xmlns:b='http://www.google.com/2005/gml/b'>
<head><title>Hero Test</title></head>
<body><main><h1>Title</h1><img src='https://blogger.googleusercontent.com/img/s1600/hero.jpg' width='800' height='450' alt='Hero'/></main></body>
</html>`;
  const heroFix = fixBloggerXml(staticHeroXml, maxOpts);
  assert.ok(heroFix.fixedXml.includes("<link as='image' fetchpriority='high' href='https://blogger.googleusercontent.com/img/s1600-rw/hero.jpg' rel='preload'/>"));

  // Both must be strictly idempotent
  assert.equal(fixBloggerXml(fix.fixedXml, maxOpts).hasChanges, false);
  assert.equal(fixBloggerXml(heroFix.fixedXml, maxOpts).hasChanges, false);
});

test('computeLineDiff aligns unchanged, modified, and added lines', () => {
  const orig = 'line1\nline2 & raw\nline3';
  const mod = 'line1\nline2 &amp; raw\nline-added\nline3';
  const diff = computeLineDiff(orig, mod);

  assert.equal(diff.stats.unchanged, 2);
  assert.equal(diff.stats.modified, 1);
  assert.equal(diff.stats.added, 1);
  assert.equal(diff.stats.removed, 0);
});

test('JSON and Markdown reporters serialize audit output cleanly', () => {
  const flawed = SAMPLE_THEMES.find((t) => t.id === 'flawed-editorial')!;
  const audit = auditBloggerXml(flawed.xml);
  const fix = fixBloggerXml(flawed.xml);

  const json = generateJsonReport(audit, 'blog.xml', fix);
  const parsed = JSON.parse(json);
  assert.equal(parsed.tool, 'blogger-xml-auditor');
  assert.equal(parsed.file, 'blog.xml');
  assert.equal(parsed.appliedFixes.totalFixes, fix.totalFixes);

  const md = generateMarkdownReport(audit, 'blog.xml', fix);
  assert.ok(md.includes('# Blogger XML Audit Report'));
  assert.ok(md.includes('Safe Fixer Changes'));
  assert.ok(md.includes('xml-unescaped-ampersand'));
});
