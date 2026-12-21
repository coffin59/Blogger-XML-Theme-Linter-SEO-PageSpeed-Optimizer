import type { FixChange, FixMode, FixOptions, FixResult } from './types';

export function getFixOptionsForMode(mode: FixMode): FixOptions {
  if (mode === 'safe') {
    return {
      asyncCss: false,
      minifySkinCss: false,
      deferBodyScripts: false,
      disableBloggerCss: false,
      disableBloggerJs: false,
      addAllHeadContent: false,
      fixHeadingHierarchy: false,
      preloadHeroImage: false,
    };
  }
  if (mode === 'pagespeed') {
    return {
      asyncCss: true,
      minifySkinCss: true,
      deferBodyScripts: true,
      disableBloggerCss: false,
      disableBloggerJs: false,
      addAllHeadContent: false,
      fixHeadingHierarchy: false,
      preloadHeroImage: false,
    };
  }
  return {
    asyncCss: true,
    minifySkinCss: true,
    deferBodyScripts: true,
    disableBloggerCss: true,
    disableBloggerJs: true,
    addAllHeadContent: true,
    fixHeadingHierarchy: true,
    preloadHeroImage: true,
  };
}

const VALID_ENTITY_PREFIX = /^&(?:amp|lt|gt|quot|apos|#[0-9]+|#x[0-9a-fA-F]+);/;
const VOID_TAG_NAMES = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

const THIRD_PARTY_ORIGINS = [
  'https://blogger.googleusercontent.com',
  'https://pagead2.googlesyndication.com',
  'https://www.googletagmanager.com',
  'https://cdnjs.cloudflare.com',
  'https://cdn.jsdelivr.net',
];

interface ProtectedSpan {
  start: number;
  end: number;
}

function findProtectedSpans(xml: string): ProtectedSpan[] {
  const spans: ProtectedSpan[] = [];
  let i = 0;
  const len = xml.length;

  while (i < len) {
    if (xml.startsWith('<![CDATA[', i)) {
      const end = xml.indexOf(']]>', i + 9);
      const spanEnd = end === -1 ? len : end + 3;
      spans.push({ start: i, end: spanEnd });
      i = spanEnd;
    } else if (xml.startsWith('<!--', i)) {
      const end = xml.indexOf('-->', i + 4);
      const spanEnd = end === -1 ? len : end + 3;
      spans.push({ start: i, end: spanEnd });
      i = spanEnd;
    } else if (xml.startsWith('<?', i)) {
      const end = xml.indexOf('?>', i + 2);
      const spanEnd = end === -1 ? len : end + 2;
      spans.push({ start: i, end: spanEnd });
      i = spanEnd;
    } else {
      i++;
    }
  }
  return spans;
}

function escapeBareAmpersands(xml: string): { result: string; count: number } {
  const spans = findProtectedSpans(xml);
  let spanIdx = 0;
  let count = 0;
  let out = '';
  let i = 0;
  const len = xml.length;

  while (i < len) {
    if (spanIdx < spans.length && i >= spans[spanIdx].start) {
      out += xml.slice(spans[spanIdx].start, spans[spanIdx].end);
      i = spans[spanIdx].end;
      spanIdx++;
      continue;
    }

    if (xml[i] === '&') {
      const slice = xml.slice(i, i + 12);
      if (!VALID_ENTITY_PREFIX.test(slice)) {
        out += '&amp;';
        count++;
        i++;
        continue;
      }
    }

    out += xml[i];
    i++;
  }

  return { result: out, count };
}

/**
 * Transform opening tags safely while skipping CDATA sections, XML comments, and processing instructions.
 */
function transformOpeningTags(
  xml: string,
  transformer: (tagName: string, rawTag: string, context: { inHead: boolean; inBody: boolean; inNoscript: boolean; selfClosing: boolean }) => string
): string {
  const spans = findProtectedSpans(xml);
  let spanIdx = 0;
  let out = '';
  let i = 0;
  let inHead = false;
  let inBody = false;
  let noscriptDepth = 0;
  const len = xml.length;

  while (i < len) {
    if (spanIdx < spans.length && i >= spans[spanIdx].start) {
      out += xml.slice(spans[spanIdx].start, spans[spanIdx].end);
      i = spans[spanIdx].end;
      spanIdx++;
      continue;
    }

    if (xml[i] === '<') {
      // Closing tag
      if (xml[i + 1] === '/') {
        const end = xml.indexOf('>', i + 2);
        if (end !== -1) {
          const closeRaw = xml.slice(i, end + 1);
          const closeName = closeRaw.slice(2, -1).trim().toLowerCase();
          if (closeName === 'head') inHead = false;
          if (closeName === 'body') inBody = false;
          if (closeName === 'noscript' && noscriptDepth > 0) noscriptDepth--;
          out += closeRaw;
          i = end + 1;
          continue;
        }
      }

      // Opening tag (skip DOCTYPE / !)
      if (i + 1 < len && /[A-Za-z_:]/.test(xml[i + 1])) {
        let j = i + 1;
        while (j < len && /[A-Za-z0-9_.:-]/.test(xml[j])) j++;
        const tagName = xml.slice(i + 1, j);

        // Scan until unquoted '>'
        let quote: '"' | "'" | null = null;
        while (j < len) {
          const ch = xml[j];
          if (quote) {
            if (ch === quote) quote = null;
          } else {
            if (ch === '"' || ch === "'") quote = ch;
            else if (ch === '>') break;
          }
          j++;
        }

        if (j < len && xml[j] === '>') {
          const rawTag = xml.slice(i, j + 1);
          const selfClosing = rawTag.endsWith('/>');
          const lowerTag = tagName.toLowerCase();
          const transformed = transformer(tagName, rawTag, {
            inHead,
            inBody,
            inNoscript: noscriptDepth > 0,
            selfClosing,
          });
          if (lowerTag === 'head' && !selfClosing) inHead = true;
          if (lowerTag === 'body' && !selfClosing) inBody = true;
          if (lowerTag === 'noscript' && !selfClosing) noscriptDepth++;
          out += transformed;
          i = j + 1;
          continue;
        }
      }
    }

    out += xml[i];
    i++;
  }

  return out;
}

function hasAttribute(rawTag: string, attrName: string): boolean {
  const escaped = attrName.replace(/[:.]/g, '\\$&');
  const re = new RegExp(`\\s${escaped}\\s*=`, 'i');
  return re.test(rawTag);
}

function getAttributeValue(rawTag: string, attrName: string): string | null {
  const escaped = attrName.replace(/[:.]/g, '\\$&');
  const re = new RegExp(`\\s${escaped}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i');
  const m = rawTag.match(re);
  if (!m) return null;
  return m[1] ?? m[2] ?? '';
}

function setAttributeValue(rawTag: string, attrName: string, newValue: string): string {
  const escaped = attrName.replace(/[:.]/g, '\\$&');
  const re = new RegExp(`(\\s${escaped}\\s*=\\s*)(["'])([^"']*)\\2`, 'i');
  return rawTag.replace(re, `$1$2${newValue}$2`);
}

function addAttributeToTag(rawTag: string, attrSnippet: string): string {
  if (rawTag.endsWith('/>')) {
    return rawTag.slice(0, -2).trimEnd() + ` ${attrSnippet}/>`;
  }
  return rawTag.slice(0, -1).trimEnd() + ` ${attrSnippet}>`;
}

function fixUnclosedSimpleAnchors(xml: string): { result: string; count: number } {
  let count = 0;
  const re = /(<a\b(?![^>]*\/>)[^>]*>)([^<]*)(<\/(?:div|li|p|td|th|h[1-6]|b:includable)>)/gi;
  const result = xml.replace(re, (_match, openTag: string, text: string, closeBlock: string) => {
    count++;
    return `${openTag}${text}</a>${closeBlock}`;
  });
  return { result, count };
}

function makeUniqueWidgetId(baseId: string, usedIds: Set<string>): string {
  const match = baseId.match(/^(.*?)(\d+)$/);
  const prefix = match ? match[1] : `${baseId}_`;
  let num = match ? parseInt(match[2], 10) + 1 : 2;
  let candidate = `${prefix}${num}`;
  while (usedIds.has(candidate)) {
    num++;
    candidate = `${prefix}${num}`;
  }
  return candidate;
}

/**
 * Safely minify inline <b:skin><![CDATA[...]]></b:skin> CSS while strictly
 * preserving Blogger Theme Designer <Group> and <Variable> comment blocks.
 */
function minifyBloggerSkinCss(xml: string): { result: string; count: number; savedBytes: number } {
  let count = 0;
  let savedBytes = 0;

  const result = xml.replace(
    /(<b:(?:skin|template-skin)\b[^>]*><!\[CDATA\[)([\s\S]*?)(\]\]><\/b:(?:skin|template-skin)>)/gi,
    (fullMatch, open: string, css: string, close: string) => {
      const preservedBlocks: string[] = [];
      // Preserve Blogger <Group>/<Variable> comments verbatim using safe placeholders
      let work = css.replace(/\/\*[\s\S]*?\*\//g, (comment) => {
        if (/<(?:Group|Variable)\b/i.test(comment)) {
          const token = `__BLOGGER_VAR_BLOCK_${preservedBlocks.length}__`;
          preservedBlocks.push(comment);
          return token;
        }
        return '';
      });

      // Collapse whitespace without breaking quoted strings or calc() operators
      const parts = work.split(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/g);
      work = parts
        .map((part, idx) => {
          if (idx % 2 === 1) return part; // keep quoted strings verbatim
          return part
            .replace(/\s+/g, ' ')
            .replace(/\s*([{};,])\s*/g, '$1')
            .replace(/:\s+/g, ':')
            .replace(/;}/g, '}')
            .trim();
        })
        .join('');

      // Restore preserved Blogger Variable/Group blocks
      preservedBlocks.forEach((block, idx) => {
        work = work.replace(`__BLOGGER_VAR_BLOCK_${idx}__`, `\n${block}\n`);
      });

      const minified = work.trim();
      if (minified.length < css.trim().length && minified !== css.trim()) {
        count++;
        savedBytes += css.length - minified.length;
        return `${open}\n${minified}\n${close}`;
      }
      return fullMatch;
    }
  );

  return { result, count, savedBytes };
}

/**
 * Safely normalize skipped heading levels (e.g. h1 -> h3 becomes h1 -> h2)
 * on matched opening/closing pairs outside CDATA, comments, and PIs.
 */
function fixSkippedHeadings(xml: string): { result: string; count: number } {
  const spans = findProtectedSpans(xml);
  let spanIdx = 0;
  let out = '';
  let i = 0;
  const len = xml.length;
  let prevEffectiveLevel: number | null = null;
  let count = 0;
  const headingStack: Array<{ origLevel: number; newLevel: number }> = [];

  while (i < len) {
    if (spanIdx < spans.length && i >= spans[spanIdx].start) {
      out += xml.slice(spans[spanIdx].start, spans[spanIdx].end);
      i = spans[spanIdx].end;
      spanIdx++;
      continue;
    }

    if (xml[i] === '<') {
      // Closing heading tag </h1-6>
      const closeMatch = xml.slice(i, i + 12).match(/^<\/(h([1-6]))\s*>/i);
      if (closeMatch) {
        const origLevel = parseInt(closeMatch[2], 10);
        const matchIdx = (() => {
          for (let s = headingStack.length - 1; s >= 0; s--) {
            if (headingStack[s].origLevel === origLevel) return s;
          }
          return -1;
        })();
        if (matchIdx !== -1) {
          const entry = headingStack.splice(matchIdx, 1)[0];
          const prefix = closeMatch[1][0] === 'H' ? 'H' : 'h';
          out += `</${prefix}${entry.newLevel}>`;
          i += closeMatch[0].length;
          continue;
        }
      }

      // Opening heading tag <h1-6 ...>
      const openMatch = xml.slice(i, i + 6).match(/^<(h([1-6]))(?=[\s>/])/i);
      if (openMatch) {
        const origLevel = parseInt(openMatch[2], 10);
        let newLevel = origLevel;
        if (prevEffectiveLevel !== null && origLevel - prevEffectiveLevel > 1) {
          newLevel = prevEffectiveLevel + 1;
          count++;
        }
        prevEffectiveLevel = newLevel;
        const prefix = openMatch[1][0] === 'H' ? 'H' : 'h';
        out += `<${prefix}${newLevel}`;
        i += openMatch[0].length;
        // Scan until unquoted '>' to check if self-closing
        let j = i;
        let quote: '"' | "'" | null = null;
        while (j < len) {
          const ch = xml[j];
          if (quote) {
            if (ch === quote) quote = null;
          } else {
            if (ch === '"' || ch === "'") quote = ch;
            else if (ch === '>') break;
          }
          j++;
        }
        const isSelfClosing = j > i && xml[j - 1] === '/';
        if (j < len && !isSelfClosing) {
          headingStack.push({ origLevel, newLevel });
        }
        continue;
      }
    }

    out += xml[i];
    i++;
  }

  return { result: out, count };
}

function findFirstStaticHeroImageUrl(xml: string): string | null {
  const spans = findProtectedSpans(xml);
  let spanIdx = 0;
  let i = 0;
  const len = xml.length;

  while (i < len) {
    if (spanIdx < spans.length && i >= spans[spanIdx].start) {
      i = spans[spanIdx].end;
      spanIdx++;
      continue;
    }
    if (xml[i] === '<' && /^<img(?=[\s>/])/i.test(xml.slice(i, i + 6))) {
      let j = i + 4;
      let quote: '"' | "'" | null = null;
      while (j < len) {
        const ch = xml[j];
        if (quote) {
          if (ch === quote) quote = null;
        } else {
          if (ch === '"' || ch === "'") quote = ch;
          else if (ch === '>') break;
        }
        j++;
      }
      const rawTag = xml.slice(i, j + 1);
      const src = getAttributeValue(rawTag, 'src');
      if (src && /^https?:\/\//i.test(src)) {
        return src;
      }
      return null;
    }
    i++;
  }
  return null;
}

export function fixBloggerXml(xml: string, options: FixOptions = {}): FixResult {
  const {
    asyncCss = false,
    minifySkinCss = false,
    deferBodyScripts = false,
    disableBloggerCss = false,
    disableBloggerJs = false,
    addAllHeadContent = false,
    fixHeadingHierarchy = false,
    preloadHeroImage = false,
  } = options;
  const changes: FixChange[] = [];
  let current = xml;

  const record = (ruleId: string, label: string, count: number, description: string) => {
    if (count > 0) {
      changes.push({ ruleId, label, count, description });
    }
  };

  // 1. Escape bare ampersands outside CDATA, comments, and valid XML entities
  const ampFix = escapeBareAmpersands(current);
  current = ampFix.result;
  record(
    'xml-unescaped-ampersand',
    'Escaped bare ampersands',
    ampFix.count,
    'Replaced unescaped "&" characters with "&amp;" outside CDATA blocks and XML entities.'
  );

  // 2. Self-close unclosed HTML void tags (<meta>, <link>, <img>, <br>, <hr>, <input>)
  let voidCount = 0;
  current = transformOpeningTags(current, (tagName, rawTag, ctx) => {
    if (!ctx.selfClosing && VOID_TAG_NAMES.has(tagName.toLowerCase())) {
      voidCount++;
      return rawTag.slice(0, -1).trimEnd() + '/>';
    }
    return rawTag;
  });
  record(
    'xml-unclosed-void-tag',
    'Self-closed HTML void tags',
    voidCount,
    'Converted unclosed void tags (such as <meta>, <link>, <img>, <br>) to strict XML self-closing syntax.'
  );

  // 3. Close simple unclosed <a> tags followed directly by block closing tags
  const anchorCloseFix = fixUnclosedSimpleAnchors(current);
  current = anchorCloseFix.result;
  record(
    'xml-malformed-anchor',
    'Closed unclosed <a> tags',
    anchorCloseFix.count,
    'Inserted missing </a> closing tags before parent block closers.'
  );

  // 4. Rename duplicate <b:widget> IDs deterministically
  const usedWidgetIds = new Set<string>();
  let dupWidgetCount = 0;
  current = transformOpeningTags(current, (tagName, rawTag) => {
    if (tagName === 'b:widget') {
      const id = getAttributeValue(rawTag, 'id');
      if (id) {
        if (usedWidgetIds.has(id)) {
          const newId = makeUniqueWidgetId(id, usedWidgetIds);
          usedWidgetIds.add(newId);
          dupWidgetCount++;
          return rawTag.replace(
            new RegExp(`(\\bid\\s*=\\s*)(["'])${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\2`),
            `$1$2${newId}$2`
          );
        }
        usedWidgetIds.add(id);
      }
    }
    return rawTag;
  });
  record(
    'blogger-duplicate-widget-id',
    'Renamed duplicate widget IDs',
    dupWidgetCount,
    'Assigned unique IDs to duplicate <b:widget> declarations without changing widget content.'
  );

  // 5. Add lang="en" to <html> if missing
  let langCount = 0;
  current = transformOpeningTags(current, (tagName, rawTag) => {
    if (tagName.toLowerCase() === 'html') {
      if (!hasAttribute(rawTag, 'lang') && !hasAttribute(rawTag, 'expr:lang') && !hasAttribute(rawTag, 'xml:lang')) {
        langCount++;
        return addAttributeToTag(rawTag, "lang='en'");
      }
    }
    return rawTag;
  });
  record(
    'a11y-missing-lang',
    'Added lang attribute to <html>',
    langCount,
    "Added lang='en' to the root <html> element for screen-reader accessibility."
  );

  // 6. Optimize <img> tags properly for LCP (PageSpeed Insights best practice):
  //    - First <img> (LCP candidate): loading='eager' fetchpriority='high' (fix loading='lazy' if present!)
  //    - Subsequent offscreen <img> tags: loading='lazy' decoding='async'
  //    - Blogger CDN /s1600/ or /s0/ -> WebP -rw
  //    - Missing alt -> alt=''
  let imgAltCount = 0;
  let imgLcpCount = 0;
  let imgLazyCount = 0;
  let imgDecodeCount = 0;
  let imgWebpCount = 0;
  let imgIndex = 0;

  current = transformOpeningTags(current, (tagName, rawTag) => {
    if (tagName.toLowerCase() === 'img') {
      const isFirstCandidate = imgIndex === 0;
      imgIndex++;
      let updated = rawTag;

      if (!hasAttribute(updated, 'alt') && !hasAttribute(updated, 'expr:alt')) {
        updated = addAttributeToTag(updated, "alt=''");
        imgAltCount++;
      }

      const loadingVal = (getAttributeValue(updated, 'loading') ?? '').toLowerCase();
      const fetchPrio = (getAttributeValue(updated, 'fetchpriority') ?? '').toLowerCase();

      if (isFirstCandidate) {
        if (loadingVal === 'lazy') {
          updated = setAttributeValue(updated, 'loading', 'eager');
          imgLcpCount++;
        } else if (!hasAttribute(updated, 'loading') && !hasAttribute(updated, 'expr:loading')) {
          updated = addAttributeToTag(updated, "loading='eager'");
          imgLcpCount++;
        }
        if (fetchPrio !== 'high') {
          if (hasAttribute(updated, 'fetchpriority')) {
            updated = setAttributeValue(updated, 'fetchpriority', 'high');
          } else {
            updated = addAttributeToTag(updated, "fetchpriority='high'");
          }
          if (loadingVal !== 'lazy' && hasAttribute(rawTag, 'loading')) {
            imgLcpCount++;
          }
        }
      } else {
        const isEagerHero = loadingVal === 'eager' || fetchPrio === 'high';
        if (!hasAttribute(updated, 'loading') && !hasAttribute(updated, 'expr:loading') && !isEagerHero) {
          updated = addAttributeToTag(updated, "loading='lazy'");
          imgLazyCount++;
        }
        if (!hasAttribute(updated, 'decoding') && !isEagerHero) {
          updated = addAttributeToTag(updated, "decoding='async'");
          imgDecodeCount++;
        }
      }

      // Upgrade Blogger CDN /s1600/ or /s0/ image tokens to WebP (-rw)
      const srcVal = getAttributeValue(updated, 'src');
      if (srcVal && /(?:blogger\.googleusercontent\.com|bp\.blogspot\.com)\/.*\/(s1600|s0)\//i.test(srcVal) && !/-rw/i.test(srcVal)) {
        const nextSrc = srcVal.replace(/\/(s1600|s0)\//i, '/$1-rw/');
        updated = setAttributeValue(updated, 'src', nextSrc);
        imgWebpCount++;
      }

      return updated;
    }
    return rawTag;
  });
  record(
    'a11y-img-missing-alt',
    'Added missing alt attributes',
    imgAltCount,
    "Added alt='' to images missing alt text. Replace with descriptive text for non-decorative images."
  );
  record(
    'cwv-lcp-priority-hint',
    'Prioritized primary LCP image',
    imgLcpCount,
    "Set loading='eager' fetchpriority='high' on the first image so PageSpeed LCP loads immediately instead of waiting on lazy-load."
  );
  record(
    'cwv-img-missing-lazy',
    'Lazy-loaded offscreen images',
    imgLazyCount,
    "Added loading='lazy' to below-the-fold <img> tags."
  );
  record(
    'cwv-img-missing-decoding',
    'Added async image decoding',
    imgDecodeCount,
    "Added decoding='async' to offscreen images."
  );
  record(
    'cwv-blogger-unoptimized-image-url',
    'Enabled Blogger WebP (-rw) URLs',
    imgWebpCount,
    'Updated Blogger CDN /s1600/ and /s0/ image URLs to serve WebP (-rw).'
  );

  // 7. Add rel='noopener noreferrer' to target="_blank" anchors missing it
  let noopenerCount = 0;
  current = transformOpeningTags(current, (tagName, rawTag) => {
    if (tagName.toLowerCase() === 'a') {
      const target = (getAttributeValue(rawTag, 'target') ?? '').toLowerCase();
      const rel = (getAttributeValue(rawTag, 'rel') ?? '').toLowerCase();
      if (target === '_blank' && !rel.includes('noopener')) {
        noopenerCount++;
        if (hasAttribute(rawTag, 'rel')) {
          return rawTag.replace(
            /(\brel\s*=\s*)(["'])([^"']*)\2/i,
            (_m, prefix: string, q: string, existing: string) =>
              `${prefix}${q}${[existing.trim(), 'noopener', 'noreferrer'].filter(Boolean).join(' ')}${q}`
          );
        }
        return addAttributeToTag(rawTag, "rel='noopener noreferrer'");
      }
    }
    return rawTag;
  });
  record(
    'a11y-link-missing-noopener',
    'Secured target="_blank" links',
    noopenerCount,
    "Added rel='noopener noreferrer' to external links opening in a new tab."
  );

  // 8. Defer render-blocking external <script> tags in <head> (and optionally <body>)
  let headScriptDeferCount = 0;
  let bodyScriptDeferCount = 0;
  current = transformOpeningTags(current, (tagName, rawTag, ctx) => {
    if (tagName.toLowerCase() === 'script') {
      const hasSrc = hasAttribute(rawTag, 'src') || hasAttribute(rawTag, 'expr:src');
      const isAsync = hasAttribute(rawTag, 'async');
      const isDefer = hasAttribute(rawTag, 'defer');
      const type = (getAttributeValue(rawTag, 'type') ?? '').toLowerCase();
      if (hasSrc && !isAsync && !isDefer && type !== 'application/ld+json' && type !== 'module') {
        if (ctx.inHead) {
          headScriptDeferCount++;
          return addAttributeToTag(rawTag, "defer='defer'");
        }
        if (deferBodyScripts && ctx.inBody) {
          bodyScriptDeferCount++;
          return addAttributeToTag(rawTag, "defer='defer'");
        }
      }
    }
    return rawTag;
  });
  record(
    'cwv-render-blocking-script',
    'Deferred render-blocking head scripts',
    headScriptDeferCount,
    "Added defer='defer' to external <script> tags inside <head>."
  );
  record(
    'cwv-render-blocking-body-script',
    'Deferred blocking body scripts',
    bodyScriptDeferCount,
    "Added defer='defer' to non-deferred external <script> tags inside <body>."
  );

  // 9. Ensure Google Fonts stylesheet URLs include display=swap (prevents FOIT)
  let fontSwapCount = 0;
  current = transformOpeningTags(current, (tagName, rawTag, ctx) => {
    if (tagName.toLowerCase() === 'link' && ctx.inHead && !ctx.inNoscript) {
      const rel = (getAttributeValue(rawTag, 'rel') ?? '').toLowerCase();
      const href = getAttributeValue(rawTag, 'href');
      if (rel === 'stylesheet' && href && /fonts\.googleapis\.com/i.test(href) && !/display=swap/i.test(href)) {
        const sep = href.includes('?') ? '&amp;' : '?';
        fontSwapCount++;
        return setAttributeValue(rawTag, 'href', `${href}${sep}display=swap`);
      }
    }
    return rawTag;
  });
  record(
    'cwv-font-missing-display-swap',
    'Added display=swap to Google Fonts',
    fontSwapCount,
    'Appended &amp;display=swap to Google Fonts URLs to prevent invisible text during font load.'
  );

  // 10. Optional PageSpeed Boost: Convert render-blocking external CSS in <head> to async print->all
  if (asyncCss) {
    let asyncCssCount = 0;
    const headMatchCss = current.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i);
    if (headMatchCss) {
      const headInner = headMatchCss[1];
      // Mask <noscript>...</noscript> blocks so fallback links are never transformed
      const noscriptBlocks: string[] = [];
      let masked = headInner.replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, (m) => {
        const tok = `__NOSCRIPT_BLOCK_${noscriptBlocks.length}__`;
        noscriptBlocks.push(m);
        return tok;
      });

      masked = masked.replace(/([ \t]*)(<link\b[^>]*\/?>)/gi, (full, indent: string, rawTag: string) => {
        const rel = (getAttributeValue(rawTag, 'rel') ?? '').toLowerCase();
        const href = getAttributeValue(rawTag, 'href');
        const media = (getAttributeValue(rawTag, 'media') ?? '').toLowerCase();
        if (
          rel === 'stylesheet' &&
          href &&
          /^https?:\/\//i.test(href) &&
          !hasAttribute(rawTag, 'onload') &&
          media !== 'print'
        ) {
          asyncCssCount++;
          const normalizedOrig = rawTag.endsWith('/>') ? rawTag : rawTag.slice(0, -1).trimEnd() + '/>';
          let asyncTag = normalizedOrig;
          if (hasAttribute(asyncTag, 'media')) {
            asyncTag = setAttributeValue(asyncTag, 'media', 'print');
          } else {
            asyncTag = addAttributeToTag(asyncTag, "media='print'");
          }
          asyncTag = addAttributeToTag(asyncTag, `onload="this.media='all'"`);
          return `${indent}${asyncTag}\n${indent}<noscript>${normalizedOrig}</noscript>`;
        }
        return full;
      });

      noscriptBlocks.forEach((blk, idx) => {
        masked = masked.replace(`__NOSCRIPT_BLOCK_${idx}__`, blk);
      });

      if (asyncCssCount > 0) {
        current = current.replace(headInner, () => masked);
        record(
          'cwv-render-blocking-css',
          'Made external stylesheets non-blocking',
          asyncCssCount,
          "Converted render-blocking CSS to media='print' onload=\"this.media='all'\" with <noscript> fallback."
        );
      }
    }
  }

  // 11. Inject missing Google Fonts preconnect hints and third-party dns-prefetch hints inside <head>
  const headMatch = current.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i);
  if (headMatch) {
    const headInner = headMatch[1];
    const hasGoogleFont = /fonts\.googleapis\.com/i.test(headInner) && /rel\s*=\s*['"]stylesheet['"]/i.test(headInner);
    const linkTags = headInner.match(/<link\b[^>]*>/gi) ?? [];
    const hasPreconnect = linkTags.some(
      (tag) =>
        /rel\s*=\s*['"]preconnect['"]/i.test(tag) &&
        /fonts\.(?:googleapis|gstatic)\.com/i.test(tag)
    );

    if (hasGoogleFont && !hasPreconnect) {
      const preconnectSnippet =
        "  <link href='https://fonts.googleapis.com' rel='preconnect'/>\n" +
        "  <link crossorigin='anonymous' href='https://fonts.gstatic.com' rel='preconnect'/>\n";
      const updatedInner = headInner.replace(
        /([ \t]*<link\b[^>]*fonts\.googleapis\.com[^>]*\/?>)/i,
        `${preconnectSnippet}$1`
      );
      if (updatedInner !== headInner) {
        current = current.replace(headInner, () => updatedInner);
        record(
          'cwv-missing-font-preconnect',
          'Added Google Fonts preconnect hints',
          1,
          'Inserted preconnect <link> tags for fonts.googleapis.com and fonts.gstatic.com.'
        );
      }
    }
  }

  // 12. Optional PageSpeed Boost: Safely minify <b:skin> CSS (preserving <Group> & <Variable>)
  if (minifySkinCss) {
    const minRes = minifyBloggerSkinCss(current);
    current = minRes.result;
    if (minRes.count > 0) {
      record(
        'cwv-unminified-skin-css',
        'Minified inline <b:skin> CSS',
        minRes.count,
        `Saved ${(minRes.savedBytes / 1024).toFixed(2)} KB while preserving Blogger <Variable> and <Group> definitions.`
      );
    }
  }

  // 13. Inject missing SEO / Open Graph / Twitter Card / Canonical / dns-prefetch tags before </head>
  const headMatchAfter = current.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i);
  if (headMatchAfter) {
    const headInner = headMatchAfter[1];
    const injections: string[] = [];

    if (!/<meta\b[^>]*name\s*=\s*['"]viewport['"]/i.test(headInner)) {
      injections.push("  <meta content='width=device-width, initial-scale=1.0' name='viewport'/>");
      record(
        'seo-missing-viewport',
        'Added viewport meta tag',
        1,
        'Added responsive mobile viewport configuration inside <head>.'
      );
    }

    if (!/<meta\b[^>]*name\s*=\s*['"]description['"]/i.test(headInner)) {
      injections.push(
        "  <b:if cond='data:blog.metaDescription'>\n" +
          "    <meta expr:content='data:blog.metaDescription' name='description'/>\n" +
          "  </b:if>"
      );
      record(
        'seo-missing-meta-description',
        'Added Blogger meta description',
        1,
        'Injected conditional meta description bound to data:blog.metaDescription.'
      );
    }

    if (!/<link\b[^>]*rel\s*=\s*['"]canonical['"]/i.test(headInner)) {
      injections.push("  <link expr:href='data:blog.canonicalUrl' rel='canonical'/>");
      record(
        'seo-missing-canonical',
        'Added canonical URL tag',
        1,
        'Injected <link rel="canonical"> bound to data:blog.canonicalUrl.'
      );
    }

    const missingOg: string[] = [];
    if (!/property\s*=\s*['"]og:title['"]/i.test(headInner)) {
      missingOg.push("  <meta expr:content='data:blog.pageTitle' property='og:title'/>");
    }
    if (!/property\s*=\s*['"]og:description['"]/i.test(headInner)) {
      missingOg.push("  <meta expr:content='data:blog.metaDescription' property='og:description'/>");
    }
    if (!/property\s*=\s*['"]og:type['"]/i.test(headInner)) {
      missingOg.push("  <meta content='website' property='og:type'/>");
    }
    if (!/property\s*=\s*['"]og:url['"]/i.test(headInner)) {
      missingOg.push("  <meta expr:content='data:blog.canonicalUrl' property='og:url'/>");
    }
    if (missingOg.length > 0) {
      injections.push(...missingOg);
      record(
        'seo-missing-og-tags',
        'Added Open Graph tags',
        missingOg.length,
        'Injected missing og:title, og:description, og:type, and og:url tags using Blogger expressions.'
      );
    }

    const missingTwitter: string[] = [];
    if (!/name\s*=\s*['"]twitter:card['"]/i.test(headInner)) {
      missingTwitter.push("  <meta content='summary_large_image' name='twitter:card'/>");
    }
    if (!/name\s*=\s*['"]twitter:title['"]/i.test(headInner)) {
      missingTwitter.push("  <meta expr:content='data:blog.pageTitle' name='twitter:title'/>");
    }
    if (!/name\s*=\s*['"]twitter:description['"]/i.test(headInner)) {
      missingTwitter.push("  <meta expr:content='data:blog.metaDescription' name='twitter:description'/>");
    }
    if (missingTwitter.length > 0) {
      injections.push(...missingTwitter);
      record(
        'seo-missing-twitter-cards',
        'Added Twitter Card tags',
        missingTwitter.length,
        'Injected missing twitter:card, twitter:title, and twitter:description meta tags.'
      );
    }

    // Add dns-prefetch for referenced third-party origins
    const headLinkTags = headInner.match(/<link\b[^>]*>/gi) ?? [];
    const existingHints = new Set<string>();
    for (const tag of headLinkTags) {
      const rel = (getAttributeValue(tag, 'rel') ?? '').toLowerCase();
      const href = (getAttributeValue(tag, 'href') ?? '').replace(/\/+$/, '').toLowerCase();
      if ((rel === 'preconnect' || rel === 'dns-prefetch') && href) existingHints.add(href);
    }
    let originHintCount = 0;
    for (const origin of THIRD_PARTY_ORIGINS) {
      const host = origin.replace('https://', '');
      if (current.toLowerCase().includes(host) && !existingHints.has(origin.toLowerCase())) {
        injections.push(`  <link href='${origin}' rel='dns-prefetch'/>`);
        originHintCount++;
      }
    }
    record(
      'cwv-missing-origin-preconnect',
      'Added CDN dns-prefetch hints',
      originHintCount,
      'Added early dns-prefetch links for third-party origins referenced in the theme.'
    );

    // Max 90+ Boost: add <b:include data='blog' name='all-head-content'/> if missing
    if (addAllHeadContent && !/<b:include\b[^>]*name\s*=\s*['"]all-head-content['"]/i.test(headInner)) {
      injections.push("  <b:include data='blog' name='all-head-content'/>");
      record(
        'seo-missing-all-head-content',
        'Added Blogger all-head-content include',
        1,
        "Injected <b:include data='blog' name='all-head-content'/> for feeds, favicons, and Blogger metadata."
      );
    }

    // Max 90+ Boost: preload first static hero image for faster LCP discovery
    if (preloadHeroImage) {
      const heroUrl = findFirstStaticHeroImageUrl(current);
      const alreadyPreloaded = heroUrl
        ? headLinkTags.some(
            (tag) =>
              (getAttributeValue(tag, 'rel') ?? '').toLowerCase() === 'preload' &&
              (getAttributeValue(tag, 'href') ?? '') === heroUrl
          )
        : true;
      if (heroUrl && !alreadyPreloaded) {
        injections.push(`  <link as='image' fetchpriority='high' href='${heroUrl}' rel='preload'/>`);
        record(
          'cwv-preload-hero-image',
          'Preloaded primary hero image',
          1,
          'Added <link rel="preload" as="image" fetchpriority="high"> for faster LCP discovery.'
        );
      }
    }

    if (injections.length > 0) {
      const block = `\n  <!-- Added by blogger-xml-auditor safe fixer -->\n${injections.join('\n')}\n`;
      current = current.replace(/([ \t]*<\/head>)/i, `${block}$1`);
    }
  }

  // 14. Max 90+ Boost: disable Blogger default render-blocking CSS & JS bundles on <html>
  if (disableBloggerCss || disableBloggerJs) {
    let bCssCount = 0;
    let bJsCount = 0;
    current = transformOpeningTags(current, (tagName, rawTag) => {
      if (tagName.toLowerCase() === 'html') {
        let updated = rawTag;
        if (disableBloggerCss && (getAttributeValue(updated, 'b:css') ?? '').toLowerCase() !== 'false') {
          updated = hasAttribute(updated, 'b:css')
            ? setAttributeValue(updated, 'b:css', 'false')
            : addAttributeToTag(updated, "b:css='false'");
          bCssCount++;
        }
        if (disableBloggerJs && (getAttributeValue(updated, 'b:js') ?? '').toLowerCase() !== 'false') {
          updated = hasAttribute(updated, 'b:js')
            ? setAttributeValue(updated, 'b:js', 'false')
            : addAttributeToTag(updated, "b:js='false'");
          bJsCount++;
        }
        return updated;
      }
      return rawTag;
    });
    record(
      'cwv-blogger-default-css-bundle',
      "Disabled Blogger default CSS bundle (b:css='false')",
      bCssCount,
      'Prevents Blogger from injecting render-blocking bundle.css. Verify layout styling after upload.'
    );
    record(
      'cwv-blogger-default-js-bundle',
      "Disabled Blogger default JS bundle (b:js='false')",
      bJsCount,
      'Prevents Blogger from injecting widgets.js. Verify dynamic widgets/comments after upload.'
    );
  }

  // 15. Max 90+ Boost: normalize skipped heading levels (e.g. h1 -> h3 => h1 -> h2)
  if (fixHeadingHierarchy) {
    const headingFix = fixSkippedHeadings(current);
    current = headingFix.result;
    record(
      'seo-heading-skip',
      'Normalized skipped heading hierarchy',
      headingFix.count,
      'Adjusted skipped heading levels (e.g. h1 -> h3 to h1 -> h2) on matched open/close pairs.'
    );
  }

  const totalFixes = changes.reduce((sum, c) => sum + c.count, 0);

  return {
    originalXml: xml,
    fixedXml: current,
    changes,
    totalFixes,
    hasChanges: current !== xml,
  };
}
