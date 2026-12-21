import {
  COURSE_CATALOG,
  DEFAULT_COURSE,
  normalizeExamPart,
  type CourseName,
  type ExamPart,
  type GradeLevel,
  type MathTask,
  type TaskCategory,
  type TopicArea,
} from '../types';

const FIGURE_BLOCK_REGEX =
  /(^[ \t]*```(?:figur(?:e)?|json)?[ \t]*\r?\n[\s\S]*?"type"\s*:\s*"(?:graph|triangle|unit-circle)"[\s\S]*?```[ \t]*$|^[ \t]*```figur(?:e)?[ \t]*\r?\n[\s\S]*?```[ \t]*$)/gim;

export function detectCourse(
  raw: string,
  fallback: CourseName = DEFAULT_COURSE
): CourseName {
  const cleaned = raw.replace(/\buppgift\s*\d+\s*[a-z]?\b/gi, '');
  if (/fysik/i.test(cleaned)) return fallback;
  if (/fördjupning/i.test(cleaned)) return 'Matematik – fördjupning';
  if (/fortsättning\s*(?:nivå\s*)?2/i.test(cleaned))
    return 'Matematik – fortsättning nivå 2';
  if (/fortsättning\s*(?:nivå\s*)?1\s*b\b/i.test(cleaned))
    return 'Matematik – fortsättning nivå 1b';
  if (/fortsättning\s*(?:nivå\s*)?1\s*c?\b/i.test(cleaned))
    return 'Matematik – fortsättning nivå 1c';
  if (/nivå\s*2\s*b\b|\b2b\b|matte\s*2b\b|matematik\s*2b\b/i.test(cleaned))
    return 'Matematik – nivå 2b';
  if (/nivå\s*2\s*c\b|\b2c\b|matte\s*2c\b|matematik\s*2c\b/i.test(cleaned))
    return 'Matematik – nivå 2c';
  if (/nivå\s*1\s*b\b|\b1b\b|matte\s*1b\b|matematik\s*1b\b/i.test(cleaned))
    return 'Matematik – nivå 1b';
  if (/nivå\s*1\s*c\b|\b1c\b|matte\s*1c\b|matematik\s*1c\b/i.test(cleaned))
    return 'Matematik – nivå 1c';
  return fallback;
}

function detectPart(raw: string): ExamPart {
  if (/\bdelprov\s*a\b|\bdel\s*a\b/i.test(raw)) return 'Delprov A';
  if (/\bdelprov\s*[bcd]\b|\bdel\s*[bcd]\b/i.test(raw)) return 'Delprov B';

  if (
    /(?:digitala\s*verktyg|miniräknare|hjälpmedel)\s*:\s*(?:ja|digitala\s*verktyg\s*tillåtna|tillåtna|miniräknare\s*tillåten)/i.test(
      raw
    )
  ) {
    return 'Delprov B';
  }
  if (
    /(?:digitala\s*verktyg|miniräknare|hjälpmedel)\s*:\s*(?:nej|inga\s*digitala\s*verktyg|ej\s*tillåtna|ej\s*miniräknare)/i.test(
      raw
    )
  ) {
    return 'Delprov A';
  }

  return 'Delprov A';
}

function detectTopic(
  raw: string,
  course: CourseName = DEFAULT_COURSE
): TopicArea {
  const courseDef = COURSE_CATALOG.find((c) => c.id === course);
  if (courseDef) {
    const lowerRaw = raw.toLowerCase();
    const exactMatch = courseDef.topics.find((t) =>
      lowerRaw.includes(t.title.toLowerCase())
    );
    if (exactMatch) return exactMatch.title;
  }

  if (course === 'Matematik – fortsättning nivå 2') {
    if (/trigonometri/i.test(raw)) return 'Trigonometri';
    if (/integral|rotationsvolym|area/i.test(raw))
      return 'Integraler & rotationsvolymer';
    if (/komplex|polynom/i.test(raw))
      return 'Komplexa tal & polynomekvationer';
    return 'Derivata och differentialekvationer';
  }

  if (course === 'Matematik – nivå 1b' || course === 'Matematik – nivå 1c') {
    if (/sannolikhet|statistik|träddiagram|lägesmått|spridningsmått/i.test(raw)) {
      return 'Sannolikhet och statistik';
    }
    if (/samband|förändring|rät\s*linje|funktion|exponential/i.test(raw)) {
      return 'Samband och förändring';
    }
    if (
      /geometri|likformig|pythagoras/i.test(raw) ||
      (course === 'Matematik – nivå 1c' && /trigonometri|vektor/i.test(raw))
    ) {
      return 'Geometri';
    }
    if (/algebra|ekvation|olikhet|formel/i.test(raw)) {
      return 'Algebra och ekvationer';
    }
    return 'Taluppfattning och aritmetik';
  }

  if (course === 'Matematik – nivå 2b' || course === 'Matematik – nivå 2c') {
    if (/statistik|normalfördelning|standardavvikelse|regression/i.test(raw)) {
      return 'Statistik';
    }
    if (
      /geometri|randvinkel|avstånd|mittpunkt/i.test(raw) ||
      (course === 'Matematik – nivå 2c' && /korda/i.test(raw))
    ) {
      return 'Geometri och koordinatgeometri';
    }
    if (/exponential|logaritm/i.test(raw)) {
      return 'Exponential- och logaritmfunktioner';
    }
    if (/andragrad|pq-formel|parabel/i.test(raw)) {
      return 'Andragradsfunktioner och andragradsekvationer';
    }
    return 'Algebra och ekvationer';
  }

  if (
    course === 'Matematik – fortsättning nivå 1b' ||
    course === 'Matematik – fortsättning nivå 1c'
  ) {
    if (/integral|primitiv|area\s*under/i.test(raw)) {
      return 'Integral och primitiv funktion';
    }
    if (
      /extrempunkt|teckenstudium|andraderivata|kurvkonstruktion|optimering/i.test(
        raw
      )
    ) {
      return 'Derivatan och funktioner';
    }
    if (/gränsvärde|derivata|ändringskvot/i.test(raw)) {
      return 'Gränsvärden och derivata';
    }
    if (
      course === 'Matematik – fortsättning nivå 1c' &&
      /trigonometri|enhetscirkel|sinussats|cosinussats|areasats/i.test(raw)
    ) {
      return 'Trigonometri';
    }
    return 'Algebra och polynom';
  }

  if (
    /differentialekvation|begynnelsevillkor|partikulärlösning|homogen|inhomogen|karaktäristisk\s*ekvation/i.test(
      raw
    )
  ) {
    return 'Differentialekvationer';
  }
  if (
    /talföljd|rekursion|rekursiv|differensekvation|aritmetisk|geometrisk/i.test(
      raw
    )
  ) {
    return 'Talföljder och rekursion';
  }
  if (/analys|integral|derivata|gränsvärde|matris|vektor/i.test(raw)) {
    return 'Fördjupad analys';
  }
  if (
    /kombinatorik|permutation|kombination|binomial|mängd|lådprincip/i.test(raw)
  ) {
    return 'Kombinatorik och mängdlära';
  }
  if (
    /talteori|talbas|primtal|delbarhet|kongruens|modulo|euklides|diofant/i.test(
      raw
    )
  ) {
    return 'Talteori';
  }
  return 'Bevisföring och logik';
}

function hasExplicitTopic(raw: string): boolean {
  return /trigonometri|integral|primitiv|rotationsvolym|area|komplex|polynom|derivata|differentialekvation|taluppfattning|aritmetik|algebra|ekvation|geometri|samband|sannolikhet|statistik|andragrad|logaritm|gränsvärde|talföljd|differensekvation|bevis|logik|talteori|talbas|kombinatorik|mängd|rekursion|analys/i.test(
    raw
  );
}

function detectLevel(raw: string): GradeLevel {
  const withoutPart = raw.replace(/\b(?:delprov\s*[a-d]|del\s*[a-d])\b/gi, '');
  if (/\bA\b/.test(withoutPart) || /nivå\s*A\b/i.test(withoutPart)) return 'A';
  if (/\bC\b/.test(withoutPart) || /nivå\s*C\b/i.test(withoutPart)) return 'C';
  return 'E';
}

function detectCategory(raw: string): TaskCategory {
  if (/problemlösning/i.test(raw)) return 'Problemlösning';
  if (/förståelse/i.test(raw)) return 'Förståelse';
  if (/resonemang/i.test(raw)) return 'Resonemang';
  return 'Standard';
}

function sumRegexCaptures(text: string, regex: RegExp): number {
  let total = 0;
  for (const m of text.matchAll(regex)) {
    total += Number(m[1]);
  }
  return total;
}

function tryParseExplicitPoints(
  raw: string
): { e: number; c: number; a: number } | null {
  if (!raw) return null;

  // 1. Snedstrecksformat: 1/2/0
  const slashMatch = raw.match(/(\d+)\s*\/\s*(\d+)\s*\/\s*(\d+)/);
  if (slashMatch) {
    return {
      e: Number(slashMatch[1]),
      c: Number(slashMatch[2]),
      a: Number(slashMatch[3]),
    };
  }

  // Ta bort kurskoder som "nivå 1c", "1b", "2c" så att de inte tolkas som poäng
  const cleaned = raw
    .replace(
      /\b(?:matematik|matte|fysik)\s*(?:[–-]\s*)?(?:fortsättning\s*)?(?:nivå\s*)?[12][bc]?\b/gi,
      ''
    )
    .replace(/\bnivå\s*[12][bc]?\b/gi, '')
    .replace(/\b[12][bc]\b/g, '');

  // 2. Siffra FÖRE bokstav: "(1 E, 1 C)", "(2 C, 1 A)", "1E, 2C", "2 E"
  const numBeforeE = sumRegexCaptures(
    cleaned,
    /(?:^|[\s(,;+·•])(\d+)\s*E(?=[^A-Za-zåäöÅÄÖ]|$)/g
  );
  const numBeforeC = sumRegexCaptures(
    cleaned,
    /(?:^|[\s(,;+·•])(\d+)\s*C(?=[^A-Za-zåäöÅÄÖ]|$)/g
  );
  const numBeforeA = sumRegexCaptures(
    cleaned,
    /(?:^|[\s(,;+·•])(\d+)\s*A(?=[^A-Za-zåäöÅÄÖ]|$)/g
  );
  if (numBeforeE + numBeforeC + numBeforeA > 0) {
    return { e: numBeforeE, c: numBeforeC, a: numBeforeA };
  }

  // 3. Bokstav FÖRE siffra: "E 1 · C 2 · A 0", "E: 2, C: 1"
  const eMatch = cleaned.match(/\bE\s*[:=]?\s*(\d+)/i);
  const cMatch = cleaned.match(/\bC\s*[:=]?\s*(\d+)/i);
  const aMatch = cleaned.match(/\bA\s*[:=]?\s*(\d+)/i);
  if (eMatch || cMatch || aMatch) {
    return {
      e: eMatch ? Number(eMatch[1]) : 0,
      c: cMatch ? Number(cMatch[1]) : 0,
      a: aMatch ? Number(aMatch[1]) : 0,
    };
  }

  return null;
}

function tryParseHeaderPoints(
  headerLine: string
): { e: number; c: number; a: number } | null {
  if (!headerLine) return null;

  // Kolla först parenteser i rubriken, t.ex. "Nivå C (1 E, 1 C)" eller "(2 C, 1 A)"
  for (const m of headerLine.matchAll(/\(([^)]+)\)/g)) {
    const pts = tryParseExplicitPoints(m[1]);
    if (pts && pts.e + pts.c + pts.a > 0) return pts;
  }

  // Annars kolla |-separerade fält i rubriken (bakifrån, hoppa över "### Uppgift N")
  const parts = headerLine.split('|');
  for (let i = parts.length - 1; i >= 1; i--) {
    const pts = tryParseExplicitPoints(parts[i]);
    if (pts && pts.e + pts.c + pts.a > 0) return pts;
  }

  return null;
}

function tryParseGradingPoints(
  grading: string
): { e: number; c: number; a: number } | null {
  if (!grading) return null;

  const sumForLevel = (letter: 'E' | 'C' | 'A'): number =>
    sumRegexCaptures(
      grading,
      new RegExp(
        `\\+\\s*(\\d+)\\s*(?:\\\\text\\{\\s*|\\\\[,;:~]\\s*|\\$\\s*)?${letter}(?:_|\\}|[^A-Za-zåäöÅÄÖ]|$)`,
        'g'
      )
    );

  const e = sumForLevel('E');
  const c = sumForLevel('C');
  const a = sumForLevel('A');
  if (e + c + a > 0) {
    return { e, c, a };
  }
  return null;
}

function extractInlineSlashPoints(text: string): {
  cleanedText: string;
  points: { e: number; c: number; a: number } | null;
} {
  if (!text) return { cleanedText: text, points: null };

  const mathBlocks: string[] = [];
  const masked = text.replace(
    /(^[ \t]*```(?:figur(?:e)?|json)?[ \t]*\r?\n[\s\S]*?"type"\s*:\s*"(?:graph|triangle|unit-circle)"[\s\S]*?```[ \t]*$|^[ \t]*```figur(?:e)?[ \t]*\r?\n[\s\S]*?```[ \t]*$\vert{}\$\$[\s\S]*?\$\$\vert{}\$[^$\n]+?\$|\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\])/gim,
    (match) => {
      const token = `__MATH_PROTECT_${mathBlocks.length}__`;
      mathBlocks.push(match);
      return token;
    }
  );

  const inlinePtsRegex =
    /(?:[ \t]*)(?:\*{1,2}|_)?\(\s*(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*(?:p\vert{}poäng))?\s*\)(?:\*{1,2}|_)?(?=[ \t]*$)/gim;

  let totalE = 0;
  let totalC = 0;
  let totalA = 0;
  let matchCount = 0;

  const withoutTags = masked.replace(
    inlinePtsRegex,
    (_full, eStr: string, cStr: string, aStr: string) => {
      totalE += Number(eStr);
      totalC += Number(cStr);
      totalA += Number(aStr);
      matchCount++;
      return '';
    }
  );

  if (matchCount === 0) {
    return { cleanedText: text, points: null };
  }

  const restored = withoutTags
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .replace(
      /__MATH_PROTECT_(\d+)__/g,
      (_, idx) => mathBlocks[Number(idx)] ?? ''
    );

  return {
    cleanedText: restored,
    points: { e: totalE, c: totalC, a: totalA },
  };
}

function parsePoints(
  raw: string,
  fallbackLevel: GradeLevel
): { e: number; c: number; a: number } {
  const explicit = tryParseExplicitPoints(raw);
  if (explicit) return explicit;

  if (fallbackLevel === 'A') return { e: 1, c: 1, a: 2 };
  if (fallbackLevel === 'C') return { e: 1, c: 2, a: 0 };
  return { e: 2, c: 0, a: 0 };
}

function deriveLevelFromPoints(
  points: { e: number; c: number; a: number },
  fallback: GradeLevel
): GradeLevel {
  if (points.a > 0) return 'A';
  if (points.c > 0) return 'C';
  if (points.e > 0) return 'E';
  return fallback;
}

export function cleanSvgBlocks(text: string): string {
  if (!text || !/<svg/i.test(text)) return text;

  const unwrapped = text.replace(
    /```[a-z]*\s*\r?\n?\s*(<svg[\s\S]*?<\/svg>)\s*\r?\n?```/gi,
    '$1'
  );

  return unwrapped.replace(/<svg[\s\S]*?<\/svg>/gi, (svg) =>
    svg.replace(/\r?\n\s*\r?\n+/g, '\n')
  );
}

export function cleanBulletMathAndLists(text: string): string {
  if (!text) return text;

  let cleaned = text;

  cleaned = cleaned.replace(
    /^\s*(\$\$?)\s*[-*•]?\s*\[([ xX]?)\]\s*([^\n$]+?)\s*\1\s*$/gm,
    (_, _delim, check, math) => {
      const box = /x/i.test(check) ? '☑' : '☐';
      return `- ${box} $${math.trim()}$`;
    }
  );

  cleaned = cleaned.replace(
    /^\s*[-*•]\s*\[([ xX]?)\]\s*/gm,
    (_, check) => `- ${/x/i.test(check) ? '☑' : '☐'} `
  );

  cleaned = cleaned.replace(
    /^(\s*)[-*•]\s*\r?\n+\s*\$\$([^\n$]+?)\$\$\s*\*?\s*$/gm,
    (_, indent, math) => `${indent}- $${math.trim()}$`
  );

  cleaned = cleaned.replace(
    /^(\s*)[-*•]\s*(.*?)\$\$([^\n$]+?)\$\$(.*?)\s*\*?\s*$/gm,
    (_, indent, before, math, after) =>
      `${indent}- ${before.trim() ? `${before.trim()} ` : ''}$${math.trim()}$${after.replace(/\*+$/, '')}`
  );

  cleaned = cleaned.replace(/\*+(\$\$[\s\S]*?\$\$|\$[^$\n]+?\$)\*+/g, '$1');
  cleaned = cleaned.replace(/^\s*[-*•]\s*$/gm, '');

  return cleaned.replace(/\n{3,}/g, '\n\n');
}

export function cleanMathBlankLines(text: string): string {
  if (!text) return text;

  const cleaned = text.replace(
    /(\$\$[\s\S]*?\$\$|\$[^$]+?\$|\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\])/g,
    (mathBlock) =>
      mathBlock.replace(
        /(?:\{\s*(?:\\_|\\llcorner|⌞)\s*\}|\\_|\\llcorner|⌞)(?:[\s\\,;~{}]|\\(?:quad|qquad|enspace|thinspace|text|mathrm|mbox|mathbf|textbf))*(?:\{\s*(?:\\_|\\llcorner|⌞)\s*\}|\\_|\\llcorner|⌞)(?:[\s\\,;~{}]|\\(?:quad|qquad|enspace|thinspace|text|mathrm|mbox|mathbf|textbf)|\{\s*(?:\\_|\\llcorner|⌞)\s*\}|\\_|\\llcorner|⌞)*/g,
        '\\;\\underline{\\hspace{1.4cm}}'
      )
  );

  return cleaned.replace(/⌞{2,}/g, '________');
}

function cleanRichText(text: string): string {
  if (!text) return text;

  const figures: string[] = [];
  const masked = text.replace(FIGURE_BLOCK_REGEX, (match) => {
    const token = `__FIGURE_BLOCK_${figures.length}__`;
    figures.push(match);
    return token;
  });

  const cleaned = cleanMathBlankLines(
    cleanBulletMathAndLists(cleanSvgBlocks(masked))
  );

  return cleaned.replace(
    /__FIGURE_BLOCK_(\d+)__/g,
    (_, i) => figures[Number(i)] || ''
  );
}

type SectionKind =
  | 'prompt'
  | 'shortAnswer'
  | 'hint'
  | 'solution'
  | 'grading'
  | 'points';

function matchSectionHeader(
  line: string
): { kind: SectionKind; rest: string } | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  let working = trimmed;
  let isMdHeading = false;
  let isBold = false;

  if (/^#{1,6}\s+/.test(working)) {
    isMdHeading = true;
    working = working.replace(/^#{1,6}\s+/, '').trim();
  } else if (/^[-*•]\s+/.test(working)) {
    working = working.replace(/^[-*•]\s+/, '').trim();
  }

  if (/^\*\*[^*]+\*\*:?$/.test(working)) {
    isBold = true;
    working = working.replace(/^\*\*|\*\*:?$/g, '').trim();
    if (trimmed.endsWith(':')) {
      working += ':';
    }
  } else if (/^\*\*([^*]+):\*\*\s*(.*)$/.test(working)) {
    const m = working.match(/^\*\*([^*]+):\*\*\s*(.*)$/);
    if (m) {
      working = `${m[1].trim()}: ${m[2]}`;
    }
  }

  const headerMatch = working.match(
    /^(Uppgift(?:stext)?|Kortfacit|Facit|Svar|Ledtråd|Tips|Steg-för-steg[-\s]?lösning|Lösningsförslag|Utförlig\s+lösning|Fullständig\s+lösning|Lösning|Bedömningsanvisning(?:ar)?|Bedömning(?:\s+E\/C\/A)?|Poäng(?:\s+och\s+nivå)?)\s*(?::\s*(.*))?$/i
  );

  if (!headerMatch) return null;

  const rawLabel = headerMatch[1].toLowerCase();
  const hasColon = working.includes(':');
  const rest = (headerMatch[2] || '').trim();

  if (!hasColon && !isMdHeading && !(isBold && !rest)) {
    return null;
  }

  if (rawLabel.startsWith('uppgift')) return { kind: 'prompt', rest };
  if (rawLabel === 'kortfacit' || rawLabel === 'facit' || rawLabel === 'svar') {
    return { kind: 'shortAnswer', rest };
  }
  if (rawLabel === 'ledtråd' || rawLabel === 'tips') {
    return { kind: 'hint', rest };
  }
  if (rawLabel.includes('lösning')) return { kind: 'solution', rest };
  if (rawLabel.startsWith('bedömning')) return { kind: 'grading', rest };
  if (rawLabel.startsWith('poäng')) return { kind: 'points', rest };

  return null;
}

const TOP_META_REGEX =
  /^(?:Kurs|Delprov|Del|Provdel|Område|Nivå|Kategori|Poäng(?:\s+och\s+nivå)?|Metadata|Källa|Digitala\s+verktyg|Hjälpmedel)\s*:/i;

const BULLET_META_REGEX =
  /^\s*[-*•]\s*(?:\*\*)?(?:Kurs|Källa|Poäng(?:\s+och\s+nivå)?|Digitala\s+verktyg|Hjälpmedel|Delprov|Del|Provdel|Område|Nivå|Kategori)\s*:(?:\*\*)?/i;

interface ExtractedFields {
  prompt: string;
  shortAnswer: string;
  hint: string;
  subtopic: string;
  solution: string;
  grading: string;
  metaLines: string[];
  pointsRaw: string;
}

function extractSections(rawBody: string): ExtractedFields {
  const cleanedBody = cleanRichText(rawBody);
  const svgPlaceholders: string[] = [];
  const masked = cleanedBody.replace(
    /(^[ \t]*```(?:figur(?:e)?|json)?[ \t]*\r?\n[\s\S]*?"type"\s*:\s*"(?:graph|triangle|unit-circle)"[\s\S]*?```[ \t]*$|^[ \t]*```figur(?:e)?[ \t]*\r?\n[\s\S]*?```[ \t]*$|<svg[\s\S]*?<\/svg>)/gim,
    (match) => {
      const token = `__SVG_BLOCK_${svgPlaceholders.length}__`;
      svgPlaceholders.push(match);
      return token;
    }
  );

  const restoreSvgs = (text: string) =>
    text.replace(
      /__SVG_BLOCK_(\d+)__/g,
      (_, i) => svgPlaceholders[Number(i)] || ''
    );

  const lines = masked.split(/\r?\n/);
  const metaLines: string[] = [];
  let subtopic = '';
  const buckets: Record<SectionKind, string[]> = {
    prompt: [],
    shortAnswer: [],
    hint: [],
    solution: [],
    grading: [],
    points: [],
  };

  let currentSection: SectionKind = 'prompt';
  let inHeaderMeta = true;

  for (const line of lines) {
    const trimmed = line.trim();

    if (/^---+$/.test(trimmed)) {
      continue;
    }

    const cleanedMetaCandidate = trimmed
      .replace(/^#{1,6}\s+/, '')
      .replace(/^[-*•]\s+/, '')
      .replace(/\*\*/g, '');

    // Enrads-metadata som kan stå både före och efter uppgiftstexten
    const momentMatch = cleanedMetaCandidate.match(/^Moment\s*:\s*(.+)$/i);
    if (momentMatch && currentSection === 'prompt') {
      if (!subtopic) subtopic = momentMatch[1].trim();
      continue;
    }

    const helperMatch = cleanedMetaCandidate.match(/^Hjälpmedel\s*:\s*(.+)$/i);
    if (helperMatch && currentSection === 'prompt') {
      metaLines.push(`Hjälpmedel: ${helperMatch[1].trim()}`);
      continue;
    }

    if (
      currentSection === 'prompt' &&
      ((inHeaderMeta && TOP_META_REGEX.test(cleanedMetaCandidate)) ||
        BULLET_META_REGEX.test(trimmed))
    ) {
      metaLines.push(cleanedMetaCandidate);
      continue;
    }

    if (
      currentSection === 'prompt' &&
      buckets.prompt.length === 0 &&
      (/^Samtliga\s+\d+\s+uppgifter\b/i.test(trimmed) ||
        /^##\s+Kategori\b/i.test(trimmed) ||
        (/^###\s+/.test(trimmed) && matchSectionHeader(trimmed) === null))
    ) {
      continue;
    }

    if (trimmed !== '') {
      inHeaderMeta = false;
    }

    const header = matchSectionHeader(line);
    if (header) {
      if (
        header.kind === 'shortAnswer' &&
        currentSection === 'solution' &&
        buckets.shortAnswer.join('').trim() !== ''
      ) {
        buckets.solution.push(line);
        continue;
      }

      currentSection = header.kind;
      if (header.rest) {
        buckets[currentSection].push(header.rest);
      }
      continue;
    }

    buckets[currentSection].push(line);
  }

  return {
    prompt: restoreSvgs(buckets.prompt.join('\n')).trim(),
    shortAnswer: restoreSvgs(buckets.shortAnswer.join('\n')).trim(),
    hint: restoreSvgs(buckets.hint.join('\n')).trim(),
    subtopic,
    solution: restoreSvgs(buckets.solution.join('\n')).trim(),
    grading: restoreSvgs(buckets.grading.join('\n')).trim(),
    metaLines,
    pointsRaw: buckets.points.join('\n').trim(),
  };
}

function hasEmbeddedSections(text: string): boolean {
  return text.split(/\r?\n/).some((line) => matchSectionHeader(line) !== null);
}

/**
 * Migrerar delprov enligt Gy25 (muntlig del borttagen):
 * - Tidigare uppgifter märkta Delprov B utan explicit calculatorAllowed var skriftliga utan digitala verktyg -> Delprov A (calculatorAllowed: false).
 * - Tidigare uppgifter märkta Delprov C/D var med digitala verktyg -> Delprov B (calculatorAllowed: true).
 */
function resolveGy25PartAndCalculator(
  task: Pick<MathTask, 'part' | 'calculatorAllowed'>
): {
  part: ExamPart;
  calculatorAllowed: boolean;
} {
  const rawLower = (task.part ?? '').trim().toLowerCase();
  const hasExplicitCalc = typeof task.calculatorAllowed === 'boolean';

  if (!hasExplicitCalc) {
    if (rawLower === 'delprov b' || rawLower === 'del b') {
      return { part: 'Delprov A', calculatorAllowed: false };
    }
    if (
      rawLower === 'delprov c' ||
      rawLower === 'del c' ||
      rawLower === 'delprov d' ||
      rawLower === 'del d'
    ) {
      return { part: 'Delprov B', calculatorAllowed: true };
    }
    return { part: 'Delprov A', calculatorAllowed: false };
  }

  const normalizedPart = normalizeExamPart(task.part);
  return {
    part: normalizedPart,
    calculatorAllowed: Boolean(task.calculatorAllowed),
  };
}

function cleanExtraCourses(
  raw: MathTask['extraCourses'],
  primaryCourse: CourseName
): MathTask['extraCourses'] {
  if (!Array.isArray(raw)) return raw;
  const cleaned = Array.from(
    new Set(
      raw.filter(
        (c): c is CourseName =>
          typeof c === 'string' && c.trim().length > 0 && c !== primaryCourse
      )
    )
  );
  return cleaned.length === raw.length &&
    cleaned.every((c, i) => c === raw[i])
    ? raw
    : cleaned;
}

export function normalizeTask(task: MathTask): MathTask {
  const resolvedCourse: CourseName = task.course || DEFAULT_COURSE;
  const cleanedExtraCourses = cleanExtraCourses(
    task.extraCourses,
    resolvedCourse
  );
  const { part: normalizedPart, calculatorAllowed: resolvedCalc } =
    resolveGy25PartAndCalculator(task);
  const cleanedPrompt = cleanRichText(task.prompt);
  const inlineFromPrompt = extractInlineSlashPoints(cleanedPrompt);
  const workingPrompt = inlineFromPrompt.cleanedText;
  const cleanedShortAnswer = cleanRichText(task.shortAnswer);
  const cleanedHint = task.hint ? cleanRichText(task.hint) : task.hint;
  const cleanedSolution = cleanRichText(task.solution);
  const cleanedGrading = cleanRichText(task.grading);

  const hasTopOrBulletMeta =
    /^(?:#{1,6}\s+|[-*•]\s+)?(?:\*\*)?(?:Kurs|Nivå|Område|Moment|Poäng(?:\s+och\s+nivå)?|Kategori|Delprov|Del|Provdel|Metadata|Källa|Digitala\s+verktyg|Hjälpmedel)(?:\*\*)?\s*:/im.test(
      workingPrompt
    ) || /^Samtliga\s+\d+\s+uppgifter\b|^##\s+Kategori\b/im.test(workingPrompt);

  if (
    !hasTopOrBulletMeta &&
    !hasEmbeddedSections(workingPrompt) &&
    !hasEmbeddedSections(cleanedShortAnswer) &&
    !hasEmbeddedSections(cleanedSolution)
  ) {
    const resolvedPoints = inlineFromPrompt.points ?? task.points;
    const resolvedLevel = deriveLevelFromPoints(resolvedPoints, task.level);

    if (
      task.course === resolvedCourse &&
      cleanedExtraCourses === task.extraCourses &&
      task.part === normalizedPart &&
      task.calculatorAllowed === resolvedCalc &&
      workingPrompt === task.prompt &&
      cleanedShortAnswer === task.shortAnswer &&
      cleanedHint === task.hint &&
      cleanedSolution === task.solution &&
      cleanedGrading === task.grading &&
      resolvedLevel === task.level &&
      resolvedPoints.e === task.points.e &&
      resolvedPoints.c === task.points.c &&
      resolvedPoints.a === task.points.a
    ) {
      return task;
    }

    return {
      ...task,
      course: resolvedCourse,
      extraCourses: cleanedExtraCourses,
      part: normalizedPart,
      calculatorAllowed: resolvedCalc,
      level: resolvedLevel,
      points: resolvedPoints,
      prompt: workingPrompt,
      shortAnswer: cleanedShortAnswer,
      ...(cleanedHint ? { hint: cleanedHint } : {}),
      solution: cleanedSolution,
      grading: cleanedGrading,
    };
  }

  const extracted = extractSections(workingPrompt);
  const inlineAfterExtract = extractInlineSlashPoints(extracted.prompt);
  const metaJoined = extracted.metaLines.join(' ');

  const course = /kurs\s*:/i.test(metaJoined)
    ? detectCourse(metaJoined, resolvedCourse)
    : resolvedCourse;
  const fallbackLevel = /nivå\s*:/i.test(metaJoined)
    ? detectLevel(metaJoined)
    : task.level;
  const topic = /(?:område|kategori)\s*:/i.test(metaJoined)
    ? detectTopic(metaJoined, course)
    : task.topic;
  const part = /(?:delprov|del|provdel|källa|digitala\s*verktyg|hjälpmedel)\s*:/i.test(
    metaJoined
  )
    ? detectPart(metaJoined)
    : normalizedPart;
  const calculatorAllowed =
    typeof task.calculatorAllowed === 'boolean'
      ? task.calculatorAllowed
      : part === 'Delprov B';
  const category = /kategori\s*:/i.test(metaJoined)
    ? detectCategory(metaJoined)
    : task.category;

  let shortAnswer = extracted.shortAnswer || cleanedShortAnswer;
  let hint = extracted.hint || cleanedHint || '';
  let solution = extracted.solution || cleanedSolution;
  let grading = extracted.grading || cleanedGrading;

  if (hasEmbeddedSections(shortAnswer)) {
    const sub = extractSections(`Facit: ${shortAnswer}`);
    shortAnswer = sub.shortAnswer || shortAnswer;
    if (sub.hint && !hint) hint = sub.hint;
    if (sub.solution && !extracted.solution) solution = sub.solution;
    if (sub.grading && !extracted.grading) grading = sub.grading;
  }

  if (hasEmbeddedSections(solution)) {
    const subSol = extractSections(`Lösning:\n${solution}`);
    solution = subSol.solution || solution;
    if (subSol.grading && !extracted.grading) grading = subSol.grading;
  }

  const metaPointsLine = extracted.metaLines.find((l) => /^poäng/i.test(l));
  const rawPts = extracted.pointsRaw || metaPointsLine || '';
  const explicitPts =
    (rawPts ? tryParseExplicitPoints(rawPts) : null) ??
    inlineAfterExtract.points ??
    inlineFromPrompt.points ??
    tryParseGradingPoints(grading);
  const points = explicitPts
    ? explicitPts
    : rawPts
      ? parsePoints(rawPts, fallbackLevel)
      : task.points;
  const level = deriveLevelFromPoints(points, fallbackLevel);

  const subtopic = extracted.subtopic || task.subtopic;

  return {
    ...task,
    course,
    extraCourses: cleanExtraCourses(task.extraCourses, course),
    part,
    calculatorAllowed,
    topic,
    ...(subtopic ? { subtopic } : {}),
    level,
    category,
    points,
    prompt: inlineAfterExtract.cleanedText || workingPrompt,
    shortAnswer: shortAnswer || 'Se lösningsförslag.',
    ...(hint ? { hint } : {}),
    solution: solution || shortAnswer,
    grading,
  };
}

interface RawTaskChunk {
  headerLine: string;
  sectionContext: string;
  docContext: string;
  body: string;
}

function splitMarkdownIntoTaskChunks(markdown: string): RawTaskChunk[] {
  const lines = markdown.split(/\r?\n/);
  const chunks: RawTaskChunk[] = [];

  let docContext = '';
  let currentSectionContext = '';
  let currentHeaderLine = '';
  let currentBodyLines: string[] = [];
  let inCodeFence = false;

  const flush = () => {
    if (!currentHeaderLine) return;
    chunks.push({
      headerLine: currentHeaderLine,
      sectionContext: currentSectionContext,
      docContext,
      body: currentBodyLines.join('\n').trim(),
    });
    currentHeaderLine = '';
    currentBodyLines = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();

    if (/^```/.test(trimmed)) {
      inCodeFence = !inCodeFence;
      if (currentHeaderLine) {
        currentBodyLines.push(line);
      }
      continue;
    }

    if (!inCodeFence) {
      if (/^#\s+/.test(trimmed) && !/^##/.test(trimmed)) {
        docContext = trimmed.replace(/^#\s+/, '').trim();
        continue;
      }

      if (/^##\s+/.test(trimmed) && !/^###/.test(trimmed)) {
        if (matchSectionHeader(trimmed) === null) {
          flush();
          currentSectionContext = trimmed.replace(/^##\s+/, '').trim();
          continue;
        }
      }

      if (/^###\s+/.test(trimmed) && !/^####/.test(trimmed)) {
        if (matchSectionHeader(trimmed) === null) {
          flush();
          currentHeaderLine = trimmed;
          continue;
        }
      }
    }

    if (currentHeaderLine) {
      currentBodyLines.push(line);
    }
  }

  flush();
  return chunks;
}

export function parseMarkdownTasks(
  markdown: string,
  defaultCourse: CourseName = DEFAULT_COURSE
): MathTask[] {
  const cleaned = markdown.trim();
  if (!cleaned) return [];

  const chunks = splitMarkdownIntoTaskChunks(cleaned);
  const tasks: MathTask[] = [];

  chunks.forEach((chunk, idx) => {
    const { headerLine, sectionContext, docContext, body } = chunk;

    const pipeMetaMatch = body.match(
      /^(?:\*\*?Metadata\*\*?:?|(?:Kurs|Delprov|Del|Provdel)[^\n|]+\|[^\n]+)\n/i
    );
    const bodyWithoutPipeMeta = pipeMetaMatch
      ? body.slice(pipeMetaMatch[0].length).trim()
      : body;

    const extracted = extractSections(bodyWithoutPipeMeta);
    const inlinePromptPts = extractInlineSlashPoints(extracted.prompt);
    if (
      !inlinePromptPts.cleanedText ||
      (!extracted.shortAnswer && !extracted.solution)
    ) {
      return;
    }

    const metaSource = `${headerLine} ${pipeMetaMatch ? pipeMetaMatch[0] : ''} ${extracted.metaLines.join(' ')} ${sectionContext} ${docContext}`;
    const course = detectCourse(metaSource, defaultCourse);
    const fallbackLevel = detectLevel(headerLine + ' ' + extracted.metaLines.join(' '));

    const metaPointsLine = extracted.metaLines.find((l) => /^poäng/i.test(l));
    const ptsRaw = extracted.pointsRaw || metaPointsLine || '';

    // Prioritetsordning: 1. Explicit Poäng-rad, 2. Rubrikparentes (1 E, 1 C),
    // 3. Inline-taggar (1/1/0), 4. Summering av +N E/C/A i Bedömning, 5. Fallback
    const explicitPts =
      tryParseExplicitPoints(ptsRaw) ??
      tryParseHeaderPoints(headerLine) ??
      inlinePromptPts.points ??
      tryParseGradingPoints(extracted.grading);
    const points = explicitPts ?? parsePoints(ptsRaw, fallbackLevel);
    const level = deriveLevelFromPoints(points, fallbackLevel);

    const headerAndMeta = `${headerLine} ${pipeMetaMatch ? pipeMetaMatch[0] : ''} ${extracted.metaLines.join(' ')}`;
    const topic = hasExplicitTopic(headerAndMeta)
      ? detectTopic(headerAndMeta, course)
      : detectTopic(sectionContext || headerAndMeta, course);

    const part = detectPart(metaSource);
    const shortAnswer = extracted.shortAnswer || 'Se lösningsförslag.';
    const solution = extracted.solution || shortAnswer;
    const grading =
      extracted.grading ||
      'E: Korrekt metod och godtagbar ansats.\nC: Korrekt genomförd beräkning.\nA: Fullständig och välmotiverad lösning.';

    tasks.push({
      id: `imp-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      course,
      part,
      calculatorAllowed: part === 'Delprov B',
      topic,
      ...(extracted.subtopic ? { subtopic: extracted.subtopic } : {}),
      level,
      category: detectCategory(headerAndMeta),
      prompt: inlinePromptPts.cleanedText,
      shortAnswer,
      ...(extracted.hint ? { hint: extracted.hint } : {}),
      solution,
      grading,
      points,
      source: 'supabase',
    });
  });

  return tasks;
}

export function buildAiPromptTemplate(
  course: CourseName = DEFAULT_COURSE
): string {
  const courseDef =
    COURSE_CATALOG.find((c) => c.id === course) ??
    COURSE_CATALOG.find((c) => c.id === DEFAULT_COURSE) ??
    COURSE_CATALOG[0];
  const sampleTopic = courseDef.topics[0]?.title ?? 'Algebra';
  const topicsList = courseDef.topics
    .map((t) => `- **${t.title}**: ${t.desc}`)
    .join('\n');

  return `Skapa 5 NP-liknande uppgifter för kursen ${courseDef.id} (Skolverket Gy25).
Använd Gy25-indelningen: Delprov A (utan digitala verktyg) och Delprov B (med digitala verktyg).

Tillåtna ämnesområden och centralt innehåll för ${courseDef.id}:
${topicsList}

VIKTIGT OM KURS & ÄMNESOMRÅDE: Samtliga uppgifter ska tillhöra kursen "${courseDef.id}" och använda exakt ett av ovanstående ämnesområden i rubriken. Blanda INTE ihop kursen med andra matematikkurser.
Använd exakt detta Markdown-format för varje uppgift (och använd $...$ eller $$...$$ runt all matematik).

VIKTIGT OM FIGURER (GRAFER, INTEGRALOMRÅDEN, TRIANGLAR & ENHETSCIRKEL):
När en uppgift kräver en graf, skuggad yta mellan kurvor, en triangel med vinklar eller enhetscirkeln, skriv ALDRIG rå SVG eller ASCII-konst. Använd i stället ett \`\`\`figur-kodblock i giltig JSON (utan trailing commas) direkt i uppgiftstexten enligt dessa exempel:

1. Graf med skuggad yta och markerad punkt (använd "piTicks": true vid trigonometriska grafer):
\`\`\`figur
{
  "type": "graph",
  "xMin": -2,
  "xMax": 4,
  "yMin": -1,
  "yMax": 10,
  "functions": [
    { "fn": "x^2", "label": "f(x) = x^2" },
    { "fn": "2x + 3", "label": "g(x) = 2x + 3" }
  ],
  "shaded": [
    { "upper": "2x + 3", "lower": "x^2", "from": -1, "to": 3, "label": "A" }
  ],
  "points": [
    { "x": 3, "y": 9, "label": "(3, 9)" }
  ]
}
\`\`\`

2. Triangel / sluttande plan (använd "right": true för rät vinkel och valfritt "altitude": { "label": "h" }):
VIKTIGT FÖR FYSIK (sluttande plan): Använd endast "type": "triangle" för att rita själva LUTNINGSPLANET (t.ex. med vinkeln mot horisontalplanet, som "25°", och "right": true). Skriv ALDRIG kraftbeteckningar (F_g, F_N, F_p) som sidonamn på triangeln – låt eleven själv rita kraftuppdelningen.
\`\`\`figur
{
  "type": "triangle",
  "sas": { "b": 7, "c": 9, "angleA": 25 },
  "sideLabels": { "b": "", "c": "", "a": "h" },
  "angles": [
    { "vertex": "A", "label": "25°" },
    { "vertex": "C", "right": true }
  ]
}
\`\`\`

3. Enhetscirkeln:
\`\`\`figur
{
  "type": "unit-circle",
  "angleDeg": 135,
  "angleLabel": "v",
  "pointLabel": "P"
}
\`\`\`

Uppgiftsmall:
### Uppgift 1 | Delprov B | ${sampleTopic} | Nivå C (1 E, 2 C)
Moment: Specifikt moment

Skriv uppgiftstexten här...

**Kortfacit:** Svaret här...
**Ledtråd:** Kort ledtråd här...
**Lösning:**
Steg-för-steg-lösning här...
**Bedömning:**
- +1 E för godtagbar ansats.
- +1 C för korrekt genomförd beräkning.
- +1 C för korrekt svar och slutsats.`;
}

export const AI_PROMPT_TEMPLATE = buildAiPromptTemplate(DEFAULT_COURSE);