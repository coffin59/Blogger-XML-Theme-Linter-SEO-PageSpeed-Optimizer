import type { AuditIssue, BloggerElementInfo, BloggerStats } from './types';

export interface ParsedAttribute {
  name: string;
  value: string;
  line: number;
  column: number;
  valueStart: number;
  valueEnd: number;
  quote: '"' | "'" | null;
}

export interface ParsedNode {
  tagName: string;
  attributes: ParsedAttribute[];
  attrMap: Record<string, string>;
  line: number;
  column: number;
  startIndex: number;
  endIndex: number;
  openTagEnd: number;
  selfClosing: boolean;
  parent: ParsedNode | null;
  inHead: boolean;
  inBody: boolean;
  textContent: string;
  children: ParsedNode[];
}

export interface XmlParseResult {
  issues: AuditIssue[];
  nodes: ParsedNode[];
  elements: BloggerElementInfo[];
  stats: BloggerStats;
  skinRanges: Array<{ start: number; end: number; byteLength: number; line: number; column: number }>;
  headNode: ParsedNode | null;
  htmlNode: ParsedNode | null;
  bodyNode: ParsedNode | null;
}

const HTML_VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

const VALID_ENTITY_RE = /^&(?:amp|lt|gt|quot|apos|#[0-9]+|#x[0-9a-fA-F]+);/;

const BLOCK_BOUNDARY_TAGS = new Set([
  'div', 'p', 'li', 'ul', 'ol', 'section', 'article', 'header', 'footer',
  'nav', 'aside', 'main', 'td', 'th', 'tr', 'table', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'b:includable', 'b:widget', 'b:section',
]);

function buildLineStarts(xml: string): number[] {
  const starts = [0];
  for (let i = 0; i < xml.length; i++) {
    const ch = xml.charCodeAt(i);
    if (ch === 10) {
      starts.push(i + 1);
    } else if (ch === 13) {
      if (xml.charCodeAt(i + 1) === 10) {
        i++;
      }
      starts.push(i + 1);
    }
  }
  return starts;
}

export function getLineCol(lineStarts: number[], index: number): { line: number; column: number } {
  let low = 0;
  let high = lineStarts.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lineStarts[mid] <= index) {
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  const lineIndex = Math.max(0, high);
  return {
    line: lineIndex + 1,
    column: index - lineStarts[lineIndex] + 1,
  };
}

export function getLineSnippet(lines: string[], line: number): string {
  const raw = lines[line - 1] ?? '';
  return raw.trim().slice(0, 140);
}

function isNameStartChar(ch: string): boolean {
  return /^[A-Za-z_:]/.test(ch);
}

function isNameChar(ch: string): boolean {
  return /^[A-Za-z0-9_.:-]/.test(ch);
}

function isWhitespace(ch: string): boolean {
  return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r';
}

export function parseBloggerXml(xml: string): XmlParseResult {
  const issues: AuditIssue[] = [];
  const nodes: ParsedNode[] = [];
  const elements: BloggerElementInfo[] = [];
  const skinRanges: XmlParseResult['skinRanges'] = [];
  const stack: ParsedNode[] = [];
  const lineStarts = buildLineStarts(xml);
  const lines = xml.split(/\r\n|\n|\r/);
  let issueSeq = 0;

  const pushIssue = (
    ruleId: string,
    severity: AuditIssue['severity'],
    title: string,
    message: string,
    index: number,
    fixable: boolean,
    suggestion: string
  ) => {
    const { line, column } = getLineCol(lineStarts, index);
    issues.push({
      id: `${ruleId}-${++issueSeq}`,
      ruleId,
      category: 'xml',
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

  let hasDoctype = false;
  let hasXmlDeclaration = false;
  let hasBloggerNamespace = false;
  let sections = 0;
  let widgets = 0;
  let includables = 0;
  let exprAttributes = 0;
  let skinBlocks = 0;
  let images = 0;
  let scripts = 0;
  let links = 0;
  let headings = 0;

  let headNode: ParsedNode | null = null;
  let htmlNode: ParsedNode | null = null;
  let bodyNode: ParsedNode | null = null;

  const widgetIds = new Map<string, { line: number; column: number }>();
  const sectionIds = new Map<string, { line: number; column: number }>();

  let i = 0;
  const len = xml.length;

  // Handle UTF-8 BOM
  if (xml.charCodeAt(0) === 0xfeff) {
    i = 1;
  }

  while (i < len) {
    if (xml[i] === '<') {
      // XML declaration or processing instruction
      if (xml.startsWith('<?', i)) {
        const end = xml.indexOf('?>', i + 2);
        if (end === -1) {
          pushIssue(
            'xml-unclosed-pi',
            'error',
            'Unclosed processing instruction',
            'XML declaration or processing instruction is missing closing "?>".',
            i,
            false,
            'Add closing "?>" to terminate the processing instruction.'
          );
          break;
        }
        if (xml.startsWith('<?xml', i)) {
          hasXmlDeclaration = true;
          const declText = xml.slice(i, end + 2);
          if (i > 0 && xml.slice(0, i).trim().length > 0) {
            pushIssue(
              'xml-declaration-position',
              'error',
              'Misplaced XML declaration',
              'The <?xml ...?> declaration must appear at the very start of the document.',
              i,
              false,
              'Move <?xml version="1.0" encoding="UTF-8" ?> to line 1, column 1.'
            );
          }
          if (!/version\s*=/.test(declText)) {
            pushIssue(
              'xml-declaration-version',
              'error',
              'Missing XML version attribute',
              'XML declaration should include version="1.0".',
              i,
              false,
              'Specify <?xml version="1.0" encoding="UTF-8" ?>.'
            );
          }
        }
        i = end + 2;
        continue;
      }

      // Comment <!-- ... -->
      if (xml.startsWith('<!--', i)) {
        const end = xml.indexOf('-->', i + 4);
        if (end === -1) {
          pushIssue(
            'xml-unclosed-comment',
            'error',
            'Unclosed XML comment',
            'XML comment started with "<!--" is never closed with "-->".',
            i,
            false,
            'Close the comment with "-->".'
          );
          break;
        }
        const commentBody = xml.slice(i + 4, end);
        const doubleDashIdx = commentBody.indexOf('--');
        if (doubleDashIdx !== -1) {
          pushIssue(
            'xml-comment-double-hyphen',
            'error',
            'Invalid "--" inside XML comment',
            'Strict XML forbids double hyphens ("--") inside comment bodies (triggers SAXParseException).',
            i + 4 + doubleDashIdx,
            false,
            'Replace "--" inside the comment text with a single hyphen or spaces.'
          );
        }
        i = end + 3;
        continue;
      }

      // CDATA section <![CDATA[ ... ]]>
      if (xml.startsWith('<![CDATA[', i)) {
        const end = xml.indexOf(']]>', i + 9);
        if (end === -1) {
          pushIssue(
            'xml-unclosed-cdata',
            'error',
            'Unclosed CDATA section',
            'CDATA block is missing its closing "]]>".',
            i,
            false,
            'Add closing "]]>" at the end of the CSS or JavaScript block.'
          );
          break;
        }
        const currentParent = stack[stack.length - 1];
        if (currentParent && (currentParent.tagName === 'b:skin' || currentParent.tagName === 'b:template-skin')) {
          const { line, column } = getLineCol(lineStarts, i);
          skinRanges.push({
            start: i + 9,
            end,
            byteLength: end - (i + 9),
            line,
            column,
          });
        }
        i = end + 3;
        continue;
      }

      // DOCTYPE
      if (xml.startsWith('<!DOCTYPE', i) || xml.startsWith('<!doctype', i)) {
        hasDoctype = true;
        const end = xml.indexOf('>', i + 9);
        if (end === -1) {
          pushIssue(
            'xml-unclosed-doctype',
            'error',
            'Unclosed DOCTYPE declaration',
            'DOCTYPE declaration is missing closing ">".',
            i,
            false,
            'Close the declaration with ">".'
          );
          break;
        }
        i = end + 1;
        continue;
      }

      // Closing tag </tag>
      if (xml[i + 1] === '/') {
        const tagStart = i;
        i += 2;
        while (i < len && isWhitespace(xml[i])) i++;
        const nameStart = i;
        while (i < len && isNameChar(xml[i])) i++;
        const closeName = xml.slice(nameStart, i);
        while (i < len && isWhitespace(xml[i])) i++;

        if (!closeName) {
          pushIssue(
            'xml-malformed-closing-tag',
            'error',
            'Malformed closing tag',
            'Closing tag "</>" does not specify a valid element name.',
            tagStart,
            false,
            'Provide the matching tag name or remove the stray "</>".'
          );
          if (xml[i] === '>') i++;
          continue;
        }

        if (xml[i] !== '>') {
          pushIssue(
            'xml-malformed-closing-tag',
            'error',
            `Malformed closing tag </${closeName}>`,
            `Expected ">" to close </${closeName}>.`,
            tagStart,
            false,
            `Fix the syntax to </${closeName}>.`
          );
          const nextGt = xml.indexOf('>', i);
          i = nextGt === -1 ? len : nextGt + 1;
        } else {
          i++;
        }

        const top = stack[stack.length - 1];
        if (!top) {
          pushIssue(
            'xml-unexpected-closing-tag',
            'error',
            `Unexpected closing tag </${closeName}>`,
            `Found closing tag </${closeName}> with no matching opening tag.`,
            tagStart,
            false,
            `Remove the extra </${closeName}> or add a matching <${closeName}>.`
          );
          continue;
        }

        if (top.tagName === closeName) {
          top.endIndex = i;
          stack.pop();
        } else {
          // Search stack for matching open tag
          let matchIdx = -1;
          for (let s = stack.length - 1; s >= 0; s--) {
            if (stack[s].tagName === closeName) {
              matchIdx = s;
              break;
            }
          }

          if (matchIdx !== -1) {
            // Unclosed elements between matchIdx+1 and top
            while (stack.length - 1 > matchIdx) {
              const unclosed = stack.pop()!;
              unclosed.endIndex = tagStart;
              const isVoid = HTML_VOID_TAGS.has(unclosed.tagName.toLowerCase());
              if (isVoid) {
                pushIssue(
                  'xml-unclosed-void-tag',
                  'error',
                  `Unclosed void element <${unclosed.tagName}>`,
                  `Blogger requires strict XHTML/XML self-closing syntax: <${unclosed.tagName} .../>. Unclosed <${unclosed.tagName}> causes SAXParseException.`,
                  unclosed.startIndex,
                  true,
                  `Change <${unclosed.tagName}> to <${unclosed.tagName}/>.`
                );
              } else if (unclosed.tagName === 'a') {
                pushIssue(
                  'xml-malformed-anchor',
                  'error',
                  'Unclosed <a> tag',
                  `Anchor tag <a> opened at line ${unclosed.line} was not closed before </${closeName}>.`,
                  unclosed.startIndex,
                  true,
                  `Add </a> before </${closeName}>.`
                );
              } else {
                pushIssue(
                  'xml-unclosed-tag',
                  'error',
                  `Unclosed <${unclosed.tagName}> tag`,
                  `Element <${unclosed.tagName}> opened at line ${unclosed.line} must be closed before </${closeName}>.`,
                  unclosed.startIndex,
                  false,
                  `Close <${unclosed.tagName}> with </${unclosed.tagName}> before </${closeName}>.`
                );
              }
            }
            const matched = stack.pop()!;
            matched.endIndex = i;
          } else {
            pushIssue(
              'xml-mismatched-tag',
              'error',
              `Mismatched closing tag </${closeName}>`,
              `Found </${closeName}>, but expected closing tag for <${top.tagName}> (opened at line ${top.line}).`,
              tagStart,
              false,
              `Change </${closeName}> to </${top.tagName}> or close <${top.tagName}> first.`
            );
          }
        }
        continue;
      }

      // Opening tag <tag ...> or self-closing <tag .../>
      if (i + 1 < len && isNameStartChar(xml[i + 1])) {
        const tagStart = i;
        i++;
        const nameStart = i;
        while (i < len && isNameChar(xml[i])) i++;
        const tagName = xml.slice(nameStart, i);
        const attributes: ParsedAttribute[] = [];
        const attrMap: Record<string, string> = {};
        const seenAttrNames = new Set<string>();
        let selfClosing = false;
        let aborted = false;

        while (i < len) {
          const hadSpace = i < len && isWhitespace(xml[i]);
          while (i < len && isWhitespace(xml[i])) i++;

          if (i >= len) {
            pushIssue(
              'xml-unclosed-tag-bracket',
              'error',
              `Unclosed opening tag <${tagName}>`,
              `Reached end of file while parsing attributes of <${tagName}>.`,
              tagStart,
              false,
              `Close the opening tag with ">" or "/>".`
            );
            aborted = true;
            break;
          }

          if (xml[i] === '/' && xml[i + 1] === '>') {
            selfClosing = true;
            i += 2;
            break;
          }

          if (xml[i] === '>') {
            i++;
            break;
          }

          if (xml[i] === '<') {
            pushIssue(
              'xml-missing-tag-bracket',
              'error',
              `Missing ">" on <${tagName}>`,
              `Encountered "<" before closing the opening tag <${tagName}>.`,
              i,
              false,
              `Add ">" to close <${tagName}>.`
            );
            aborted = true;
            break;
          }

          if (attributes.length > 0 && !hadSpace) {
            pushIssue(
              'xml-missing-attr-whitespace',
              'error',
              'Missing whitespace between attributes',
              `Attributes inside <${tagName}> must be separated by whitespace.`,
              i,
              false,
              'Add a space before this attribute name.'
            );
          }

          const attrStart = i;
          if (!isNameStartChar(xml[i])) {
            pushIssue(
              'xml-invalid-attr-name',
              'error',
              `Invalid attribute character in <${tagName}>`,
              `Unexpected character "${xml[i]}" inside opening tag <${tagName}>.`,
              i,
              false,
              'Remove or fix the malformed attribute.'
            );
            i++;
            continue;
          }

          while (i < len && isNameChar(xml[i])) i++;
          const attrName = xml.slice(attrStart, i);
          const { line: attrLine, column: attrCol } = getLineCol(lineStarts, attrStart);

          if (seenAttrNames.has(attrName)) {
            pushIssue(
              'xml-duplicate-attribute',
              'error',
              `Duplicate attribute "${attrName}"`,
              `Attribute "${attrName}" appears more than once on <${tagName}> (SAXParseException).`,
              attrStart,
              false,
              `Remove the duplicate "${attrName}" attribute.`
            );
          }
          seenAttrNames.add(attrName);

          while (i < len && isWhitespace(xml[i])) i++;

          if (xml[i] !== '=') {
            pushIssue(
              'xml-boolean-attribute',
              'error',
              `Attribute "${attrName}" missing value`,
              `Strict XML does not allow valueless attributes like "${attrName}" on <${tagName}>.`,
              attrStart,
              false,
              `Use XML syntax such as ${attrName}="${attrName}".`
            );
            attributes.push({
              name: attrName,
              value: '',
              line: attrLine,
              column: attrCol,
              valueStart: i,
              valueEnd: i,
              quote: null,
            });
            attrMap[attrName] = '';
            continue;
          }

          i++; // skip '='
          while (i < len && isWhitespace(xml[i])) i++;

          let value = '';
          let valueStart = i;
          let valueEnd = i;
          let quote: '"' | "'" | null = null;

          if (xml[i] === '"' || xml[i] === "'") {
            quote = xml[i] as '"' | "'";
            i++;
            valueStart = i;
            while (i < len && xml[i] !== quote) {
              if (xml[i] === '&') {
                const slice = xml.slice(i, i + 12);
                if (!VALID_ENTITY_RE.test(slice)) {
                  pushIssue(
                    'xml-unescaped-ampersand',
                    'error',
                    'Unescaped "&" in attribute value',
                    `Attribute "${attrName}" on <${tagName}> contains an unescaped ampersand "&" which triggers a Blogger SAXParseException.`,
                    i,
                    true,
                    'Replace bare "&" with "&amp;".'
                  );
                }
              }
              if (xml[i] === '<') {
                pushIssue(
                  'xml-unescaped-lt-attr',
                  'error',
                  'Unescaped "<" in attribute value',
                  `Attribute "${attrName}" on <${tagName}> contains "<" which is illegal in XML attributes.`,
                  i,
                  false,
                  'Replace "<" with "&lt;".'
                );
              }
              i++;
            }
            valueEnd = i;
            value = xml.slice(valueStart, valueEnd);
            if (xml[i] === quote) {
              i++;
            } else {
              pushIssue(
                'xml-unclosed-attr-quote',
                'error',
                `Unclosed quote in attribute "${attrName}"`,
                `Attribute "${attrName}" on <${tagName}> is missing its closing ${quote}.`,
                attrStart,
                false,
                `Add closing ${quote} after the attribute value.`
              );
            }
          } else {
            valueStart = i;
            while (i < len && !isWhitespace(xml[i]) && xml[i] !== '>' && !(xml[i] === '/' && xml[i + 1] === '>')) {
              i++;
            }
            valueEnd = i;
            value = xml.slice(valueStart, valueEnd);
            pushIssue(
              'xml-unquoted-attribute',
              'error',
              `Unquoted attribute "${attrName}"`,
              `XML requires attribute values to be wrapped in single or double quotes on <${tagName}>.`,
              attrStart,
              false,
              `Quote the value: ${attrName}="${value}".`
            );
          }

          if (attrName.startsWith('expr:')) {
            exprAttributes++;
          }

          attributes.push({
            name: attrName,
            value,
            line: attrLine,
            column: attrCol,
            valueStart,
            valueEnd,
            quote,
          });
          attrMap[attrName] = value;
        }

        const { line, column } = getLineCol(lineStarts, tagStart);
        const parent = stack.length > 0 ? stack[stack.length - 1] : null;
        const lowerTag = tagName.toLowerCase();

        // Check nested <a> tag (invalid HTML/Blogger markup)
        if (lowerTag === 'a' && stack.some((n) => n.tagName.toLowerCase() === 'a')) {
          pushIssue(
            'xml-malformed-anchor',
            'error',
            'Nested <a> tag detected',
            'An <a> element cannot be nested inside another <a> element. Close the previous anchor first.',
            tagStart,
            false,
            'Close the outer <a> before starting a new <a> element.'
          );
        }

        // Check void tag not self-closed
        const isVoidTag = HTML_VOID_TAGS.has(lowerTag);
        if (isVoidTag && !selfClosing && !aborted) {
          // Peek ahead: if immediately followed by </tagName>, don't double-flag
          const immediateClose = new RegExp(`^\\s*</${tagName}\\s*>`, 'i');
          if (!immediateClose.test(xml.slice(i, i + tagName.length + 10))) {
            pushIssue(
              'xml-unclosed-void-tag',
              'error',
              `Unclosed void element <${tagName}>`,
              `Blogger XML requires self-closing syntax for <${tagName}/>. Leaving it unclosed triggers a SAXParseException.`,
              tagStart,
              true,
              `Change <${tagName}...> to <${tagName}.../>.`
            );
          }
        }

        const inHead = Boolean(parent?.inHead || parent?.tagName.toLowerCase() === 'head');
        const inBody = Boolean(parent?.inBody || parent?.tagName.toLowerCase() === 'body');

        const node: ParsedNode = {
          tagName,
          attributes,
          attrMap,
          line,
          column,
          startIndex: tagStart,
          endIndex: selfClosing ? i : tagStart,
          openTagEnd: i,
          selfClosing,
          parent,
          inHead,
          inBody,
          textContent: '',
          children: [],
        };

        if (parent) {
          parent.children.push(node);
        }

        nodes.push(node);
        elements.push({
          tagName,
          attributes: attrMap,
          line,
          column,
          startIndex: tagStart,
          endIndex: node.endIndex,
          selfClosing,
          parentTag: parent?.tagName,
          inHead,
        });

        // Track top-level key nodes
        if (lowerTag === 'html' && !htmlNode) {
          htmlNode = node;
          if (attrMap['xmlns:b'] || attrMap['xmlns:data'] || attrMap['xmlns:expr']) {
            hasBloggerNamespace = true;
          }
        }
        if (lowerTag === 'head' && !headNode) headNode = node;
        if (lowerTag === 'body' && !bodyNode) bodyNode = node;

        // Track Blogger stats & structural rules
        if (tagName === 'b:section') {
          sections++;
          const id = attrMap.id;
          if (!id) {
            pushIssue(
              'blogger-section-missing-id',
              'error',
              'Missing id on <b:section>',
              'Every <b:section> must have a unique id attribute.',
              tagStart,
              false,
              'Add a unique id attribute, e.g. id="main-content".'
            );
          } else if (sectionIds.has(id)) {
            const prev = sectionIds.get(id)!;
            pushIssue(
              'blogger-duplicate-section-id',
              'error',
              `Duplicate <b:section> id "${id}"`,
              `Section id "${id}" was already defined at line ${prev.line}. Blogger requires unique section IDs.`,
              tagStart,
              false,
              `Rename this section id to a unique value (e.g. "${id}-2").`
            );
          } else {
            sectionIds.set(id, { line, column });
          }
        } else if (tagName === 'b:widget') {
          widgets++;
          const id = attrMap.id;
          const type = attrMap.type;
          if (!parent || parent.tagName !== 'b:section') {
            pushIssue(
              'blogger-widget-outside-section',
              'error',
              '<b:widget> outside <b:section>',
              `Widget${id ? ` "${id}"` : ''} must be placed directly inside a <b:section> element.`,
              tagStart,
              false,
              'Wrap this <b:widget> inside a <b:section id="...">...</b:section>.'
            );
          }
          if (!id) {
            pushIssue(
              'blogger-widget-missing-id',
              'error',
              'Missing id on <b:widget>',
              'Every <b:widget> requires a unique id attribute (e.g. Blog1, HTML1).',
              tagStart,
              false,
              'Add a unique id attribute to this widget.'
            );
          } else if (widgetIds.has(id)) {
            const prev = widgetIds.get(id)!;
            pushIssue(
              'blogger-duplicate-widget-id',
              'error',
              `Duplicate <b:widget> id "${id}"`,
              `Widget id "${id}" is already used at line ${prev.line}. Blogger rejects themes with duplicate widget IDs.`,
              tagStart,
              true,
              `Rename this duplicate widget id to a unique ID (Safe Fixer auto-renames it).`
            );
          } else {
            widgetIds.set(id, { line, column });
          }
          if (!type) {
            pushIssue(
              'blogger-widget-missing-type',
              'warning',
              `Missing type on <b:widget${id ? ` id="${id}"` : ''}>`,
              'Blogger widgets should explicitly declare a valid type attribute (e.g. Blog, HTML, Header).',
              tagStart,
              false,
              'Add type="HTML" (or the matching Blogger widget type).'
            );
          }
        } else if (tagName === 'b:includable') {
          includables++;
          if (!attrMap.id) {
            pushIssue(
              'blogger-includable-missing-id',
              'error',
              'Missing id on <b:includable>',
              'Every <b:includable> must declare an id attribute (e.g. id="main").',
              tagStart,
              false,
              'Add an id attribute to this <b:includable>.'
            );
          }
        } else if (tagName === 'b:skin' || tagName === 'b:template-skin') {
          skinBlocks++;
        } else if (lowerTag === 'img') {
          images++;
        } else if (lowerTag === 'script') {
          scripts++;
        } else if (lowerTag === 'a') {
          links++;
        } else if (/^h[1-6]$/.test(lowerTag)) {
          headings++;
        }

        // Only push onto stack if not self-closing and not an unclosed void tag
        if (!selfClosing && !aborted) {
          const isImmediatelyClosedVoid =
            isVoidTag && new RegExp(`^\\s*</${tagName}\\s*>`, 'i').test(xml.slice(i, i + tagName.length + 10));
          if (!isVoidTag || isImmediatelyClosedVoid) {
            stack.push(node);
          }
        }
        continue;
      }

      // Stray '<' character
      pushIssue(
        'xml-unescaped-lt',
        'error',
        'Unescaped "<" character',
        'Found a bare "<" that does not start a valid XML tag or comment.',
        i,
        false,
        'Escape literal "<" characters as "&lt;" or wrap scripts/styles in <![CDATA[...]]>.'
      );
      i++;
      continue;
    }

    // Text content node
    const textStart = i;
    while (i < len && xml[i] !== '<') {
      if (xml[i] === '&') {
        const slice = xml.slice(i, i + 12);
        if (!VALID_ENTITY_RE.test(slice)) {
          pushIssue(
            'xml-unescaped-ampersand',
            'error',
            'Unescaped "&" in text content',
            'Bare ampersand "&" triggers a Blogger SAXParseException. XML requires "&amp;" or a valid entity.',
            i,
            true,
            'Replace bare "&" with "&amp;".'
          );
        }
      }
      i++;
    }
    const textChunk = xml.slice(textStart, i);
    const currentParent = stack[stack.length - 1];
    if (currentParent) {
      currentParent.textContent += textChunk;
    }
  }

  // Remaining unclosed tags on stack at EOF
  while (stack.length > 0) {
    const unclosed = stack.pop()!;
    const isVoid = HTML_VOID_TAGS.has(unclosed.tagName.toLowerCase());
    if (unclosed.tagName === 'a') {
      pushIssue(
        'xml-malformed-anchor',
        'error',
        'Unclosed <a> tag',
        `Anchor tag <a> opened at line ${unclosed.line} is never closed.`,
        unclosed.startIndex,
        false,
        'Add a matching </a> tag.'
      );
    } else if (isVoid) {
      pushIssue(
        'xml-unclosed-void-tag',
        'error',
        `Unclosed void element <${unclosed.tagName}>`,
        `Element <${unclosed.tagName}> at line ${unclosed.line} must be self-closed.`,
        unclosed.startIndex,
        true,
        `Change <${unclosed.tagName}> to <${unclosed.tagName}/>.`
      );
    } else {
      pushIssue(
        'xml-unclosed-tag',
        'error',
        `Unclosed <${unclosed.tagName}> tag`,
        `Element <${unclosed.tagName}> opened at line ${unclosed.line} is missing its closing </${unclosed.tagName}> tag.`,
        unclosed.startIndex,
        false,
        `Add </${unclosed.tagName}> to properly close this element.`
      );
    }
  }

  // Check Blogger root namespace
  if (htmlNode && !hasBloggerNamespace) {
    pushIssue(
      'blogger-missing-namespace',
      'warning',
      'Missing Blogger XML namespace',
      'Root <html> tag does not declare xmlns:b="http://www.google.com/2005/gml/b".',
      htmlNode.startIndex,
      false,
      'Add xmlns:b, xmlns:data, and xmlns:expr namespace declarations to <html>.'
    );
  }

  // Check block boundary sanity for unclosed tags reported
  void BLOCK_BOUNDARY_TAGS;

  return {
    issues,
    nodes,
    elements,
    stats: {
      sections,
      widgets,
      includables,
      exprAttributes,
      skinBlocks,
      images,
      scripts,
      links,
      headings,
      lines: lines.length,
      bytes: new TextEncoder().encode(xml).length,
      hasDoctype,
      hasXmlDeclaration,
      hasBloggerNamespace,
    },
    skinRanges,
    headNode,
    htmlNode,
    bodyNode,
  };
}
