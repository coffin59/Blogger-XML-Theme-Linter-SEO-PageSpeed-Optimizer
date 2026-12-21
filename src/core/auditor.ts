import type { AuditCategory, AuditIssue, AuditResult, CategoryScores, Severity } from './types';
import { getLineSnippet, parseBloggerXml, type ParsedNode } from './xmlParser';

function hasAttr(node: ParsedNode, name: string): boolean {
  return Object.prototype.hasOwnProperty.call(node.attrMap, name);
}

function getAttr(node: ParsedNode, name: string): string {
  return node.attrMap[name] ?? '';
}

function hasAnyContentInTree(node: ParsedNode): boolean {
  if (node.textContent.trim().length > 0) return true;
  for (const child of node.children) {
    const tag = child.tagName.toLowerCase();
    if (tag === 'img' || tag === 'svg' || tag === 'b:include' || tag === 'b:eval' || tag.startsWith('data:')) {
      return true;
    }
    if (hasAnyContentInTree(child)) return true;
  }
  return false;
}

function computeCategoryScore(issues: AuditIssue[], category: AuditCategory): number {
  let score = 100;
  for (const issue of issues) {
    if (issue.category !== category) continue;
    if (issue.severity === 'error') score -= 18;
    else if (issue.severity === 'warning') score -= 8;
    else score -= 3;
  }
  return Math.max(0, Math.min(100, score));
}

export function auditBloggerXml(xml: string): AuditResult {
  const parsed = parseBloggerXml(xml);
  const lines = xml.split(/\r\n|\n|\r/);
  const issues: AuditIssue[] = [...parsed.issues];
  let seq = 0;

  const push = (
    ruleId: string,
    category: AuditCategory,
    severity: Severity,
    title: string,
    message: string,
    line: number,
    column: number,
    fixable: boolean,
    suggestion: string
  ) => {
    issues.push({
      id: `${ruleId}-${++seq}`,
      ruleId,
      category,
      severity,
      title,
      message,
      line,
      column,
      snippet: getLineSnippet(lines, line),
      fixable,
      suggestion,
    });
  };

  const headNodes = parsed.nodes.filter((n) => n.inHead);
  const headLine = parsed.headNode?.line ?? 1;
  const headCol = parsed.headNode?.column ?? 1;
  const htmlLine = parsed.htmlNode?.line ?? 1;
  const htmlCol = parsed.htmlNode?.column ?? 1;

  // --- SEO Checks ---
  if (parsed.headNode) {
    const hasTitle = parsed.nodes.some((n) => n.tagName.toLowerCase() === 'title' && n.inHead);
    if (!hasTitle) {
      push(
        'seo-missing-title',
        'seo',
        'error',
        'Missing <title> element',
        'No <title> tag found inside <head>. Search engines and browsers rely on <title> for ranking and tab labels.',
        headLine,
        headCol,
        false,
        'Add <title><data:blog.pageTitle/></title> inside <head>.'
      );
    }

    const hasMetaDesc = headNodes.some(
      (n) => n.tagName.toLowerCase() === 'meta' && getAttr(n, 'name').toLowerCase() === 'description'
    );
    if (!hasMetaDesc) {
      push(
        'seo-missing-meta-description',
        'seo',
        'warning',
        'Missing meta description',
        'No <meta name="description"> tag found inside <head>. Blogger themes should bind data:blog.metaDescription conditionally.',
        headLine,
        headCol,
        true,
        'Inject <b:if cond="data:blog.metaDescription"><meta expr:content="data:blog.metaDescription" name="description"/></b:if>.'
      );
    }

    const hasViewport = headNodes.some(
      (n) => n.tagName.toLowerCase() === 'meta' && getAttr(n, 'name').toLowerCase() === 'viewport'
    );
    if (!hasViewport) {
      push(
        'seo-missing-viewport',
        'seo',
        'warning',
        'Missing viewport meta tag',
        'No <meta name="viewport"> tag found. Mobile usability and SEO rankings depend on responsive viewport configuration.',
        headLine,
        headCol,
        true,
        'Add <meta content="width=device-width, initial-scale=1.0" name="viewport"/> inside <head>.'
      );
    }

    const ogProps = new Set(
      headNodes
        .filter((n) => n.tagName.toLowerCase() === 'meta' && getAttr(n, 'property').toLowerCase().startsWith('og:'))
        .map((n) => getAttr(n, 'property').toLowerCase())
    );
    const requiredOg = ['og:title', 'og:description', 'og:type', 'og:url'];
    const missingOg = requiredOg.filter((prop) => !ogProps.has(prop));
    if (missingOg.length > 0) {
      push(
        'seo-missing-og-tags',
        'seo',
        'warning',
        'Incomplete Open Graph metadata',
        `Missing Open Graph tag(s): ${missingOg.join(', ')}. Social link previews will fall back to generic snippets.`,
        headLine,
        headCol,
        true,
        'Inject Blogger expression-bound og:title, og:description, og:type, and og:url meta tags.'
      );
    }

    const twitterNames = new Set(
      headNodes
        .filter((n) => n.tagName.toLowerCase() === 'meta' && getAttr(n, 'name').toLowerCase().startsWith('twitter:'))
        .map((n) => getAttr(n, 'name').toLowerCase())
    );
    const requiredTwitter = ['twitter:card', 'twitter:title', 'twitter:description'];
    const missingTwitter = requiredTwitter.filter((t) => !twitterNames.has(t));
    if (missingTwitter.length > 0) {
      push(
        'seo-missing-twitter-cards',
        'seo',
        'warning',
        'Missing Twitter Card metadata',
        `Missing Twitter Card tag(s): ${missingTwitter.join(', ')}.`,
        headLine,
        headCol,
        true,
        'Add twitter:card, twitter:title, and twitter:description meta tags inside <head>.'
      );
    }

    const hasCanonical = headNodes.some(
      (n) => n.tagName.toLowerCase() === 'link' && getAttr(n, 'rel').toLowerCase() === 'canonical'
    );
    if (!hasCanonical) {
      push(
        'seo-missing-canonical',
        'seo',
        'info',
        'Missing canonical link tag',
        'No <link rel="canonical"> found. Canonical URLs prevent duplicate indexing on Blogger mobile (?m=1) and archive pages.',
        headLine,
        headCol,
        true,
        'Add <link expr:href="data:blog.canonicalUrl" rel="canonical"/> inside <head>.'
      );
    }

    const hasAllHeadContent = headNodes.some(
      (n) => n.tagName === 'b:include' && getAttr(n, 'name') === 'all-head-content'
    );
    if (!hasAllHeadContent) {
      push(
        'seo-missing-all-head-content',
        'seo',
        'info',
        'Missing Blogger all-head-content include',
        "Standard <b:include data='blog' name='all-head-content'/> was not found inside <head>.",
        headLine,
        headCol,
        false,
        "Include <b:include data='blog' name='all-head-content'/> inside <head> to emit feeds, favicons, and Blogger meta defaults."
      );
    }
  } else if (parsed.htmlNode) {
    push(
      'seo-missing-head',
      'seo',
      'error',
      'Missing <head> section',
      'Document has no <head> element for metadata, styles, or SEO tags.',
      htmlLine,
      htmlCol,
      false,
      'Add a <head>...</head> element inside <html>.'
    );
  }

  // Heading hierarchy (h1 - h6)
  const headingNodes = parsed.nodes.filter((n) => /^h[1-6]$/i.test(n.tagName));
  if (parsed.bodyNode && headingNodes.length === 0) {
    push(
      'seo-missing-h1',
      'seo',
      'warning',
      'No heading elements found',
      'The template body contains no <h1>–<h6> headings. Add a semantic <h1> for the primary blog or post title.',
      parsed.bodyNode.line,
      parsed.bodyNode.column,
      false,
      'Use <h1> for the primary page title inside your Header or Blog post template.'
    );
  } else if (headingNodes.length > 0) {
    const h1Nodes = headingNodes.filter((n) => n.tagName.toLowerCase() === 'h1');
    if (h1Nodes.length === 0) {
      push(
        'seo-missing-h1',
        'seo',
        'warning',
        'Missing <h1> heading',
        `Headings start at <${headingNodes[0].tagName}> without an <h1> element.`,
        headingNodes[0].line,
        headingNodes[0].column,
        false,
        'Ensure each page view exposes a single semantic <h1> heading.'
      );
    } else if (h1Nodes.length > 1) {
      for (const extraH1 of h1Nodes.slice(1)) {
        push(
          'seo-multiple-h1',
          'seo',
          'info',
          'Multiple <h1> headings detected',
          'Multiple <h1> elements exist in the template. Wrap conditional views with <b:if> or demote secondary titles to <h2>.',
          extraH1.line,
          extraH1.column,
          false,
          'Reserve <h1> for the main page/post title and use <h2>–<h3> for section headings.'
        );
      }
    }

    let prevLevel = parseInt(headingNodes[0].tagName[1], 10);
    for (let idx = 1; idx < headingNodes.length; idx++) {
      const node = headingNodes[idx];
      const level = parseInt(node.tagName[1], 10);
      if (level - prevLevel > 1) {
        push(
          'seo-heading-skip',
          'seo',
          'warning',
          `Skipped heading level (h${prevLevel} -> h${level})`,
          `Heading <${node.tagName}> jumps from <h${prevLevel}> without an intervening <h${prevLevel + 1}>.`,
          node.line,
          node.column,
          false,
          `Use <h${prevLevel + 1}> instead of <h${level}> to maintain a logical outline.`
        );
      }
      prevLevel = level;
    }
  }

  // --- Accessibility Checks ---
  if (parsed.htmlNode) {
    const hasLang = hasAttr(parsed.htmlNode, 'lang') || hasAttr(parsed.htmlNode, 'expr:lang') || hasAttr(parsed.htmlNode, 'xml:lang');
    if (!hasLang) {
      push(
        'a11y-missing-lang',
        'accessibility',
        'warning',
        'Missing lang attribute on <html>',
        'Screen readers require a lang attribute on <html> to choose the correct pronunciation profile.',
        htmlLine,
        htmlCol,
        true,
        'Add lang="en" (or expr:lang="data:blog.locale.language") to the <html> tag.'
      );
    }
  }

  const imgNodes = parsed.nodes.filter((n) => n.tagName.toLowerCase() === 'img');
  imgNodes.forEach((img, idx) => {
    const hasAlt = hasAttr(img, 'alt') || hasAttr(img, 'expr:alt');
    if (!hasAlt) {
      push(
        'a11y-img-missing-alt',
        'accessibility',
        'error',
        'Image missing alt attribute',
        '<img> element lacks an alt (or expr:alt) attribute, failing WCAG 1.1.1 Non-text Content.',
        img.line,
        img.column,
        true,
        'Add alt="" for decorative images or descriptive alt / expr:alt text for meaningful images.'
      );
    }

    const loadingVal = getAttr(img, 'loading').toLowerCase();
    const fetchPriority = getAttr(img, 'fetchpriority').toLowerCase();
    const isEagerHero = loadingVal === 'eager' || fetchPriority === 'high';
    const isFirstCandidate = idx === 0;

    if (isFirstCandidate && loadingVal === 'lazy') {
      push(
        'cwv-lcp-lazy-loaded',
        'vitals',
        'error',
        'First (LCP) image uses loading="lazy"',
        'Lazy-loading the primary above-the-fold image delays Largest Contentful Paint (LCP) and lowers PageSpeed Insights score.',
        img.line,
        img.column,
        true,
        'Change loading="lazy" on the first/hero image to loading="eager" fetchpriority="high".'
      );
    } else if (isFirstCandidate && !isEagerHero) {
      push(
        'cwv-lcp-priority-hint',
        'vitals',
        'warning',
        'Primary image missing LCP priority hint',
        'The first image in the template is likely your LCP element. Without loading="eager" fetchpriority="high", the browser delays fetching it.',
        img.line,
        img.column,
        true,
        'Add loading="eager" fetchpriority="high" to the primary above-the-fold image.'
      );
    } else if (!isFirstCandidate && !hasAttr(img, 'loading') && !hasAttr(img, 'expr:loading') && !isEagerHero) {
      push(
        'cwv-img-missing-lazy',
        'vitals',
        'warning',
        'Offscreen image missing loading="lazy"',
        'Below-the-fold images without lazy-loading compete with the hero image and waste initial bandwidth.',
        img.line,
        img.column,
        true,
        'Add loading="lazy" decoding="async" to non-hero images.'
      );
    }

    if (!isFirstCandidate && !hasAttr(img, 'decoding') && !isEagerHero) {
      push(
        'cwv-img-missing-decoding',
        'vitals',
        'info',
        'Image missing decoding="async"',
        'Adding decoding="async" helps keep offscreen image decoding off the main thread.',
        img.line,
        img.column,
        true,
        'Add decoding="async" to this <img> element.'
      );
    }

    const imgSrc = getAttr(img, 'src') || getAttr(img, 'expr:src');
    if (/(?:blogger\.googleusercontent\.com|bp\.blogspot\.com)\/.*\/(?:s1600|s0)\//i.test(imgSrc) && !/-rw/i.test(imgSrc)) {
      push(
        'cwv-blogger-unoptimized-image-url',
        'vitals',
        'warning',
        'Uncompressed Blogger CDN image URL',
        'Blogger /s1600/ or /s0/ URLs serve oversized JPEG/PNG files instead of modern WebP.',
        img.line,
        img.column,
        true,
        'Append -rw to the size token (e.g. /s1600-rw/) or use resizeImage() for WebP delivery.'
      );
    }

    const hasWidth = hasAttr(img, 'width') || hasAttr(img, 'expr:width');
    const hasHeight = hasAttr(img, 'height') || hasAttr(img, 'expr:height');
    if (!hasWidth || !hasHeight) {
      push(
        'cwv-img-missing-dimensions',
        'vitals',
        idx === 0 ? 'warning' : 'info',
        'Image missing explicit width/height',
        'Images without width and height attributes can trigger Cumulative Layout Shift (CLS) while loading.',
        img.line,
        img.column,
        false,
        'Specify explicit width and height attributes matching the image aspect ratio.'
      );
    }
  });

  // Anchor checks
  const anchorNodes = parsed.nodes.filter((n) => n.tagName.toLowerCase() === 'a');
  for (const a of anchorNodes) {
    const hasHref = hasAttr(a, 'href') || hasAttr(a, 'expr:href') || hasAttr(a, 'name') || hasAttr(a, 'id');
    if (!hasHref) {
      push(
        'a11y-anchor-missing-href',
        'accessibility',
        'warning',
        'Anchor <a> missing href attribute',
        'Anchor element has neither href nor expr:href attribute.',
        a.line,
        a.column,
        false,
        'Add a valid href / expr:href or use a <button> element for interactive actions.'
      );
    }

    const target = getAttr(a, 'target').toLowerCase();
    const rel = getAttr(a, 'rel').toLowerCase();
    if (target === '_blank' && !rel.includes('noopener')) {
      push(
        'a11y-link-missing-noopener',
        'accessibility',
        'warning',
        'External target="_blank" link missing rel="noopener noreferrer"',
        'Links opening in a new tab should include rel="noopener noreferrer" for security and performance isolation.',
        a.line,
        a.column,
        true,
        'Add rel="noopener noreferrer" to this <a> tag.'
      );
    }

    const hasLabel =
      hasAttr(a, 'aria-label') ||
      hasAttr(a, 'expr:aria-label') ||
      hasAttr(a, 'title') ||
      hasAttr(a, 'expr:title') ||
      hasAnyContentInTree(a);
    if (!hasLabel && !a.selfClosing) {
      push(
        'a11y-empty-link',
        'accessibility',
        'warning',
        'Empty link text',
        'Anchor element has no accessible text, image alt, or aria-label.',
        a.line,
        a.column,
        false,
        'Provide descriptive link text or an aria-label attribute.'
      );
    }
  }

  // Iframe title checks
  for (const iframe of parsed.nodes.filter((n) => n.tagName.toLowerCase() === 'iframe')) {
    if (!hasAttr(iframe, 'title') && !hasAttr(iframe, 'expr:title')) {
      push(
        'a11y-iframe-missing-title',
        'accessibility',
        'warning',
        '<iframe> missing title attribute',
        'Embedded frames must declare a descriptive title for assistive technology users.',
        iframe.line,
        iframe.column,
        false,
        'Add title="Embedded content description" to the <iframe>.'
      );
    }
  }

  // --- Core Web Vitals Checks ---
  if (parsed.htmlNode && parsed.stats.hasBloggerNamespace) {
    const bCss = getAttr(parsed.htmlNode, 'b:css').toLowerCase();
    if (bCss !== 'false') {
      push(
        'cwv-blogger-default-css-bundle',
        'vitals',
        'warning',
        "Default Blogger CSS bundle enabled (missing b:css='false')",
        'Without b:css="false" on <html>, Blogger injects a render-blocking bundle.css file on every page load, hurting PageSpeed FCP/LCP.',
        htmlLine,
        htmlCol,
        false,
        "Add b:css='false' to <html> once your <b:skin> includes its own reset/layout CSS."
      );
    }
    const bJs = getAttr(parsed.htmlNode, 'b:js').toLowerCase();
    if (bJs !== 'false') {
      push(
        'cwv-blogger-default-js-bundle',
        'vitals',
        'info',
        "Default Blogger JS bundle enabled (missing b:js='false')",
        'Blogger loads widgets.js by default, which can add unused JavaScript to Total Blocking Time (TBT) on Lighthouse.',
        htmlLine,
        htmlCol,
        false,
        "Only add b:js='false' if your theme does not rely on Blogger's built-in dynamic widgets or Layout controls."
      );
    }
  }

  const scriptNodes = parsed.nodes.filter((n) => n.tagName.toLowerCase() === 'script');
  for (const script of scriptNodes) {
    const hasSrc = hasAttr(script, 'src') || hasAttr(script, 'expr:src');
    const isAsync = hasAttr(script, 'async');
    const isDefer = hasAttr(script, 'defer');
    const type = getAttr(script, 'type').toLowerCase();
    const isJsonLd = type === 'application/ld+json';
    const isModule = type === 'module';

    if (hasSrc && !isAsync && !isDefer && !isJsonLd && !isModule) {
      if (script.inHead) {
        push(
          'cwv-render-blocking-script',
          'vitals',
          'error',
          'Render-blocking script in <head>',
          `External script "${getAttr(script, 'src') || getAttr(script, 'expr:src')}" blocks HTML parsing inside <head>.`,
          script.line,
          script.column,
          true,
          'Add defer="defer" (or async="async") to eliminate render blocking.'
        );
      } else {
        push(
          'cwv-render-blocking-body-script',
          'vitals',
          'warning',
          'Non-deferred external script in <body>',
          `External script "${getAttr(script, 'src') || getAttr(script, 'expr:src')}" blocks HTML parsing and can increase Total Blocking Time (TBT).`,
          script.line,
          script.column,
          true,
          'Enable "Defer body scripts" in PageSpeed Boost mode or add defer="defer" manually.'
        );
      }
    }

    if (!hasSrc && /document\.write\s*\(/i.test(script.textContent)) {
      push(
        'cwv-inline-document-write',
        'vitals',
        'warning',
        'Avoid document.write() in inline script',
        'Synchronous document.write() blocks parsing and is penalized directly by Google PageSpeed Insights.',
        script.line,
        script.column,
        false,
        'Replace document.write() with DOM creation or deferred script loading.'
      );
    }
  }

  // Render-blocking external CSS stylesheets & Google Fonts display=swap check
  const headLinks = headNodes.filter((n) => n.tagName.toLowerCase() === 'link');
  for (const link of headLinks) {
    const inNoscript = Boolean(link.parent && link.parent.tagName.toLowerCase() === 'noscript');
    if (inNoscript) continue;

    const rel = getAttr(link, 'rel').toLowerCase();
    const href = getAttr(link, 'href') || getAttr(link, 'expr:href');
    const media = getAttr(link, 'media').toLowerCase();
    const hasOnload = hasAttr(link, 'onload');

    if (rel === 'stylesheet' && href && /^https?:\/\//i.test(href)) {
      const isAsyncCss = hasOnload || media === 'print';
      if (/fonts\.googleapis\.com/i.test(href) && !/display=swap/i.test(href)) {
        push(
          'cwv-font-missing-display-swap',
          'vitals',
          'warning',
          'Google Fonts URL missing display=swap',
          'Without display=swap, text remains invisible while web fonts download (hurting First Contentful Paint).',
          link.line,
          link.column,
          true,
          'Append &amp;display=swap to the Google Fonts URL.'
        );
      }
      if (!isAsyncCss) {
        push(
          'cwv-render-blocking-css',
          'vitals',
          'warning',
          'Render-blocking external stylesheet',
          `Stylesheet "${href}" blocks first paint until downloaded and parsed.`,
          link.line,
          link.column,
          true,
          "Enable 'Async external CSS' in PageSpeed Boost mode to load non-blocking with media='print' onload=\"this.media='all'\"."
        );
      }
    }
  }

  // Google Fonts & common third-party CDN preconnect checks
  const hasGoogleFontSheet = headLinks.some(
    (n) =>
      getAttr(n, 'rel').toLowerCase() === 'stylesheet' &&
      /fonts\.googleapis\.com/i.test(getAttr(n, 'href') || getAttr(n, 'expr:href'))
  );
  const hasFontPreconnect = headLinks.some(
    (n) =>
      getAttr(n, 'rel').toLowerCase() === 'preconnect' &&
      /fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(getAttr(n, 'href'))
  );
  if (hasGoogleFontSheet && !hasFontPreconnect) {
    const fontNode = headLinks.find((n) =>
      /fonts\.googleapis\.com/i.test(getAttr(n, 'href') || getAttr(n, 'expr:href'))
    )!;
    push(
      'cwv-missing-font-preconnect',
      'vitals',
      'warning',
      'Missing Google Fonts preconnect hint',
      'Google Fonts stylesheet loaded without rel="preconnect" to fonts.googleapis.com and fonts.gstatic.com.',
      fontNode.line,
      fontNode.column,
      true,
      'Add preconnect <link> hints before the Google Fonts stylesheet.'
    );
  }

  const THIRD_PARTY_ORIGINS = [
    'https://blogger.googleusercontent.com',
    'https://pagead2.googlesyndication.com',
    'https://www.googletagmanager.com',
    'https://cdnjs.cloudflare.com',
    'https://cdn.jsdelivr.net',
  ];
  const existingHints = new Set(
    headLinks
      .filter((n) => {
        const rel = getAttr(n, 'rel').toLowerCase();
        return rel === 'preconnect' || rel === 'dns-prefetch';
      })
      .map((n) => getAttr(n, 'href').replace(/\/+$/, '').toLowerCase())
  );
  for (const origin of THIRD_PARTY_ORIGINS) {
    if (xml.toLowerCase().includes(origin.replace('https://', '')) && !existingHints.has(origin.toLowerCase())) {
      push(
        'cwv-missing-origin-preconnect',
        'vitals',
        'info',
        `Missing dns-prefetch for ${origin.replace('https://', '')}`,
        `Theme references resources on ${origin} without an early dns-prefetch/preconnect hint.`,
        headLine,
        headCol,
        true,
        `Add <link href='${origin}' rel='dns-prefetch'/> inside <head>.`
      );
    }
  }

  // Inline <b:skin> size & minification check
  for (const skin of parsed.skinRanges) {
    if (skin.byteLength > 35_000) {
      push(
        'cwv-large-skin-css',
        'vitals',
        'warning',
        'Large inline <b:skin> stylesheet',
        `<b:skin> contains ${(skin.byteLength / 1024).toFixed(1)} KB of inline CSS, which may delay First Contentful Paint.`,
        skin.line,
        skin.column,
        false,
        'Minify CSS rules inside <b:skin> and remove unused template selectors.'
      );
    }
    const skinText = xml.slice(skin.start, skin.end);
    const commentMatches = skinText.match(/\/\*[\s\S]*?\*\//g) ?? [];
    const hasPlainComment = commentMatches.some((c) => !/<(?:Group|Variable)\b/i.test(c));
    const hasExcessWhitespace = /\n[ \t]{2,}/.test(skinText) || /:\s{2,}/.test(skinText);
    if (skin.byteLength > 100 && (hasPlainComment || hasExcessWhitespace)) {
      push(
        'cwv-unminified-skin-css',
        'vitals',
        'info',
        'Unminified <b:skin> CSS',
        'Inline <b:skin> stylesheet contains extra whitespace or non-Variable comments that increase HTML payload.',
        skin.line,
        skin.column,
        true,
        "Enable 'Minify <b:skin> CSS' in PageSpeed Boost mode to trim CSS safely without removing Blogger <Variable> definitions."
      );
    }
  }

  // Sort issues by severity then line/column
  const severityOrder: Record<Severity, number> = { error: 0, warning: 1, info: 2 };
  issues.sort((a, b) => {
    const sDiff = severityOrder[a.severity] - severityOrder[b.severity];
    if (sDiff !== 0) return sDiff;
    if (a.line !== b.line) return a.line - b.line;
    return a.column - b.column;
  });

  const xmlScore = computeCategoryScore(issues, 'xml');
  const seoScore = computeCategoryScore(issues, 'seo');
  const a11yScore = computeCategoryScore(issues, 'accessibility');
  const vitalsScore = computeCategoryScore(issues, 'vitals');

  const overall = Math.round(
    xmlScore * 0.35 + seoScore * 0.25 + a11yScore * 0.2 + vitalsScore * 0.2
  );

  const scores: CategoryScores = {
    overall,
    xml: xmlScore,
    seo: seoScore,
    accessibility: a11yScore,
    vitals: vitalsScore,
  };

  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;
  const info = issues.filter((i) => i.severity === 'info').length;
  const fixable = issues.filter((i) => i.fixable).length;
  const xmlErrors = issues.filter((i) => i.category === 'xml' && i.severity === 'error').length;

  return {
    issues,
    scores,
    summary: {
      total: issues.length,
      errors,
      warnings,
      info,
      fixable,
      isValidXml: xmlErrors === 0,
    },
    stats: parsed.stats,
    auditedAt: new Date().toISOString(),
  };
}
