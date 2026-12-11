'use client';
/**
 * Enterprise XSS HTML Sanitizer
 * Strips dangerous tags, event handlers, and protocol exploits before rendering HTML.
 */

const ALLOWED_TAGS = new Set([
  'p', 'span', 'b', 'strong', 'i', 'em', 'u', 's', 'strike',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li', 'br', 'hr', 'blockquote', 'pre', 'code',
  'table', 'thead', 'tbody', 'tr', 'th', 'td',
  'a'
]);

const ALLOWED_ATTRS = new Set([
  'class', 'style', 'href', 'title', 'target', 'rel'
]);

export function sanitizeHtml(rawHtml) {
  if (!rawHtml || typeof rawHtml !== 'string') return '';

  // Use the browser DOMParser if available in DOM environment
  if (typeof window !== 'undefined' && window.DOMParser) {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(rawHtml, 'text/html');

      function cleanNode(node) {
        const children = Array.from(node.childNodes);
        for (const child of children) {
          if (child.nodeType === Node.ELEMENT_NODE) {
            const tagName = child.tagName.toLowerCase();

            // Strip forbidden tags completely
            if (!ALLOWED_TAGS.has(tagName)) {
              // Replace node with its text content
              const textNode = doc.createTextNode(child.textContent || '');
              node.replaceChild(textNode, child);
              continue;
            }

            // Strip disallowed attributes or attributes with javascript: / on* handlers
            const attrs = Array.from(child.attributes);
            for (const attr of attrs) {
              const attrName = attr.name.toLowerCase();
              const attrVal = attr.value.toLowerCase().trim();

              if (!ALLOWED_ATTRS.has(attrName) || attrName.startsWith('on')) {
                child.removeAttribute(attr.name);
              } else if (attrName === 'href') {
                if (attrVal.startsWith('javascript:') || attrVal.startsWith('vbscript:') || attrVal.startsWith('data:')) {
                  child.removeAttribute('href');
                } else {
                  child.setAttribute('rel', 'noopener noreferrer');
                }
              }
            }

            cleanNode(child);
          }
        }
      }

      cleanNode(doc.body);
      return doc.body.innerHTML;
    } catch {
      // Fallback regex sanitizer if DOMParser fails
    }
  }

  // Fallback regex-based tag stripping
  return rawHtml
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
    .replace(/on\w+\s*=\s*["'][^"']*["']/gi, '')
    .replace(/javascript:[^"']*/gi, '');
}

export function unescapeHtml(str) {
  if (!str || typeof str !== 'string') return '';
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

