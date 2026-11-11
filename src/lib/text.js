// Plain-text helpers. No Forge imports, so these run under `node --test`.

export const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

// The quote rule (ADR 0001, ADR 0002): a quote counts only if it appears
// verbatim in the source. Only whitespace runs are normalised.
export function containsVerbatim(source, quote, minLength = 8) {
  const q = norm(quote);
  return q.length >= minLength && norm(source).includes(q);
}

const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“',
  ndash: '–', mdash: '—', hellip: '…',
};

// Confluence storage format (XHTML) -> plain text, one block per line.
export function storageToText(html) {
  return String(html ?? '')
    .replace(/<br\s*\/?>|<\/(p|h[1-6]|li|tr|div|blockquote|th|td)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m)
    .split('\n')
    .map(norm)
    .filter(Boolean)
    .join('\n');
}

const ADF_BLOCKS = new Set(['paragraph', 'heading', 'listItem', 'blockquote', 'codeBlock', 'tableCell', 'tableHeader']);

// Jira ADF description -> plain text.
export function adfToText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'hardBreak') return '\n';
  const inner = (node.content ?? []).map(adfToText).join('');
  return ADF_BLOCKS.has(node.type) ? `${inner}\n` : inner;
}

export const issueText = (summary, description) => `${norm(summary)}\n\n${adfToText(description).trim()}`.trim();

export const csv = (s) => (Array.isArray(s) ? s : String(s ?? '').split(',')).map((x) => String(x).trim()).filter(Boolean);
