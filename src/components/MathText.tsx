import katex from 'katex';

interface Props {
  text: string;
  block?: boolean;
  className?: string;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderInlineFormatting(plain: string): string {
  const cleanedPlain = plain.replace(/[⌊⌞␣]{2,}/g, '________');
  const escaped = escapeHtml(cleanedPlain);
  return escaped
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br />');
}

export function normalizeMathInput(raw: string): string {
  return raw
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, inner) => `$$${inner}$$`)
    .replace(/\\\(([\s\S]+?)\\\)/g, (_, inner) => `$${inner}$`);
}

const BLANK_SYMBOL = String.raw`(?:\{\s*(?:\\lfloor|\\llcorner|⌊|⌞|␣|\\_)\s*\}|\\lfloor|\\llcorner|⌊|⌞|␣|\\_)`;
const BLANK_GAP = String.raw`(?:[\s\\,;~{}]|\\(?:quad|qquad|enspace|thinspace|hspace\{[^}]*\}|text\{[^}]*\}|mathrm\{[^}]*\}))*`;
const BLANK_RUN_RE = new RegExp(`${BLANK_SYMBOL}(?:${BLANK_GAP}${BLANK_SYMBOL})+`, 'g');

export function sanitizeTexCommand(tex: string): string {
  let cleaned = tex
    .replace(/\text\{/g, '\\text{')
    .replace(/\frac\{/g, '\\frac{')
    .replace(/[\b]ar\{/g, '\\bar{')
    .replace(BLANK_RUN_RE, '\\;\\underline{\\hspace{1.4cm}}');

  if (!/\\rfloor|⌋/.test(cleaned)) {
    cleaned = cleaned.replace(/\\lfloor|\\llcorner|⌊|⌞/g, '\\underline{\\hspace{0.4cm}}');
  }

  return cleaned.replace(
    /(^|[^\\\p{L}])(dfrac|tfrac|frac|sqrt|sin|cos|tan|ln|log|pi|int|left|right|approx|cdot|pm|le|ge|neq|to|lim|displaystyle|arg|quad|Leftrightarrow|Rightarrow|infty)(?!\p{L})/gu,
    '$1\\$2'
  );
}

function renderWithKatex(input: string): string {
  const normalized = normalizeMathInput(input);
  const tokenRe = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
  let lastIndex = 0;
  let html = '';
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(normalized)) !== null) {
    if (match.index > lastIndex) {
      html += renderInlineFormatting(normalized.slice(lastIndex, match.index));
    }
    const isDisplay = match[1] !== undefined;
    const rawTex = (isDisplay ? match[1] : match[2]).trim();
    const tex = sanitizeTexCommand(rawTex);
    try {
      html += katex.renderToString(tex, {
        displayMode: isDisplay,
        throwOnError: false,
        strict: false,
      });
    } catch {
      html += escapeHtml(match[0]);
    }
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < normalized.length) {
    html += renderInlineFormatting(normalized.slice(lastIndex));
  }

  return html;
}

export default function MathText({ text, block = false, className = '' }: Props) {
  if (!text) return null;
  const html = renderWithKatex(text);
  if (block) {
    return <div className={className} dangerouslySetInnerHTML={{ __html: html }} />;
  }
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}