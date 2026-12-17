import type { MathTask } from '../types';
// ============================================================================
// BEVISUPPGIFTER: IDENTIFIERING & CHECKLISTA FÖR SJÄLVSKATTNING
// ============================================================================

export function isProofTask(task: MathTask): boolean {
    const shortAns = (task.shortAnswer ?? '')
      .replace(/^[*_\s]+/, '')
      .trim();
  
    if (
      /^(?:bevisuppgift|bevis\s*:|visas\s+genom|resonemangsuppgift)/i.test(
        shortAns
      )
    ) {
      return true;
    }
  
    const cleanPrompt = (task.prompt ?? '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
      .trim();
  
    if (
      /(?:^|[.!?]\s+|\n\s*)(?:visa|bevisa)\s+(?:att|varför|med\b)/i.test(
        cleanPrompt
      )
    ) {
      return true;
    }
  
    return false;
  }
  
  function splitProseOutsideMath(text: string, separatorRe: RegExp): string[] {
    const mathTokens: string[] = [];
    const protectedText = text.replace(/\$[^$\n]+?\$/g, (m) => {
      const idx = mathTokens.length;
      mathTokens.push(m);
      return `@@MATH_${idx}@@`;
    });
  
    return protectedText
      .split(separatorRe)
      .map((part) =>
        part
          .replace(/@@MATH_(\d+)@@/g, (_m, i: string) => mathTokens[Number(i)] ?? '')
          .trim()
      )
      .filter(Boolean);
  }
  
  function cleanChecklistLine(raw: string): string {
    return raw
      .replace(/^[-*•\d.)]+\s*/, '')
      .replace(/^\(?\+?\d+\s*[ECA]\s*(?:poäng|p)?\)?\s*[:–-]?\s*/i, '')
      .replace(/\s*\(\+?\d+\s*[ECA]\)\s*$/i, '')
      .replace(/\.+$/, '')
      .trim();
  }
  
  function capitalizeFirst(s: string): string {
    if (!s) return s;
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  
  export function buildProofChecklist(task: MathTask): string[] {
    if (task.grading && task.grading.trim()) {
      const rawLines = task.grading
        .split(/\r?\n/)
        .map(cleanChecklistLine)
        .filter((line) => line.length >= 8);
  
      const items =
        rawLines.length >= 2
          ? rawLines
          : splitProseOutsideMath(task.grading, /\.\s+(?=[A-ZÅÄÖ0-9+])/)
              .map(cleanChecklistLine)
              .filter((line) => line.length >= 8);
  
      if (items.length >= 2) {
        return items.slice(0, 5).map(capitalizeFirst);
      }
    }
  
    if (task.shortAnswer) {
      const withoutHint = task.shortAnswer.split(/\bLedtråd\s*:/i)[0].trim();
      const viaMatch = withoutHint.match(/visas\s+genom\s+att\s+([^.)]+)/i);
      if (viaMatch && viaMatch[1]) {
        const parts = splitProseOutsideMath(viaMatch[1], /\s+och\s+/i)
          .map(cleanChecklistLine)
          .filter((p) => p.length >= 6);
        if (parts.length >= 2) {
          return parts.slice(0, 4).map(capitalizeFirst);
        }
      }
    }
  
    if (task.solution && task.solution.trim()) {
      const lines = task.solution
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(
          (l) =>
            l.length >= 10 &&
            !l.startsWith('$$') &&
            !/^(?:svar|slutsats|v\.s\.b\.?|q\.e\.d\.?)\s*[:.]?$/i.test(l)
        )
        .map(cleanChecklistLine)
        .filter((l) => l.length >= 10);
  
      if (lines.length >= 2) {
        return lines.slice(0, 4).map(capitalizeFirst);
      }
    }
  
    return [
      'Jag har definierat variabler och ställt upp ett korrekt uttryck eller antagande.',
      'Jag har genomfört den algebraiska omskrivningen eller härledningen steg för steg.',
      'Jag har skrivit en tydlig slutsats som motiverar varför påståendet alltid gäller.',
    ];
  }
  
  // ============================================================================
  // NORMALISERING & RÄTTNING AV ELEVSVAR
  // ============================================================================
  
  function normalizeArrowsAndSymbols(raw: string): string {
    let s = raw.trim();
    s = s
      .replace(/а/g, 'a').replace(/А/g, 'A')
      .replace(/с/g, 'c').replace(/С/g, 'C')
      .replace(/е/g, 'e').replace(/Е/g, 'E')
      .replace(/і/g, 'i').replace(/І/g, 'I')
      .replace(/о/g, 'o').replace(/О/g, 'O')
      .replace(/р/g, 'p').replace(/Р/g, 'P')
      .replace(/х/g, 'x').replace(/Х/g, 'X')
      .replace(/у/g, 'y').replace(/У/g, 'Y');
  
      s = s.replace(/\\%/g, '%');
      s = s.replace(/\$/g, '');
      s = s
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/(^|[\s,;|/·•–-])\*([a-hA-H0-9]+\s*[.):])\*/g, '$1$2')
        .replace(/\\\\/g, ' ');
      s = s.replace(/\{\s*,\s*\}/g, ',');
      s = s.replace(/\u02C6/g, '^');
  
    s = s
      .replace(/\\displaystyle|\\textstyle|\\scriptstyle/g, '')
      .replace(/\\left|\\right/g, '')
      .replace(/\\text\{([^}]*)\}/g, '$1')
      .replace(/\\mathrm\{([^}]*)\}/g, '$1')
      .replace(/\\mbox\{([^}]*)\}/g, '$1')
      .replace(/\\,|\\;|\\:|\\!|\\quad|\\qquad|\\ |~/g, ' ');
  
    let prev = '';
    while (prev !== s) {
      prev = s;
      s = s.replace(/\\(?:d|t)?frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)');
    }
  
    s = s
      .replace(/\^\{\s*\\circ\s*\}|\^\s*\\circ|\\circ\b/g, '°')
      .replace(/°\s+([cCfF])\b/g, '°$1');
  
    s = s.replace(
      /\\approx|\\simeq|\\cong|[≈≃]|(?<![a-zA-ZåäöÅÄÖ])(?:ungefär|cirka|ca\.?)(?![a-zA-ZåäöÅÄÖ])/gi,
      ' ≈ '
    );
  
    s = s.replace(
      /\\Longleftrightarrow|\\Leftrightarrow|\\iff|\\longleftrightarrow|\\leftrightarrow|⟺|⇔|↔|<=>|<->/g,
      ' ⇔ '
    );
  
    s = s.replace(
      /\\Longrightarrow|\\Rightarrow|\\implies|\\longrightarrow|\\rightarrow|\\to|⟹|⇒|→|=>|->/g,
      ' ⇒ '
    );
  
    s = s.replace(
      /\\Longleftarrow|\\Leftarrow|\\impliedby|\\longleftarrow|\\leftarrow|\\gets|⟸|⇐|←|<-(?!\d)/g,
      ' ⇐ '
    );
  
    // Tolka <= som implikationspil (⇐) bara när det står fristående som svar/delsvar
    // (t.ex. "<=", "a) <=", "a) <=, b) =>") – annars som olikhet (≤).
    s = s.replace(
      /(^|[,;:/·•–-]\s*|(?:^|[\s,;|/·•–-])[a-hA-H0-9]+[.):]\s*|[⇔⇒⇐]\s*)<=(?=\s*(?:$|[,;:/·•–-]|[⇔⇒⇐]|<=|\b(?:eller|alt|och|samt)\b|[a-hA-H0-9]+[.):]))/gi,
      '$1 ⇐ '
    );
    s = s.replace(/\\leq?(?![a-zA-Z])|<=/g, '≤');
    s = s.replace(/\\geq?(?![a-zA-Z])|>=/g, '≥');
  
    prev = '';
    while (prev !== s) {
      prev = s;
      s = s
        .replace(/\^\{([^{}]+)\}/g, (_m, inner: string) =>
          inner.length === 1 ? `^${inner}` : `^(${inner})`
        )
        .replace(/_\{([^{}]+)\}/g, '_$1');
    }
  
    s = s
      .replace(/\\sqrt\[([^\]]+)\]\{([^{}]+)\}/g, '(($2)^(1/($1)))')
      .replace(/\\sqrt\{([^{}]+)\}/g, '√($1)')
      .replace(/\\sqrt\s*([0-9a-zA-Z]+)/g, '√($1)')
      .replace(/\b(?:kvadrat)?roten\s+ur\s*\(/gi, '√(')
      .replace(
        /\b(?:kvadrat)?roten\s+ur\s+([0-9a-zA-Z]+(?:\/[0-9a-zA-Z]+)?)/gi,
        '√($1)'
      )
      .replace(/\b(?:sqrt|rot)\s*\(/gi, '√(')
      .replace(
        /\b(?:sqrt|rot)\s+([0-9a-zA-Z]+(?:\/[0-9a-zA-Z]+)?)/gi,
        '√($1)'
      );
  
    s = s.replace(/\{/g, '(').replace(/\}/g, ')');
  
    s = s
      .replace(/\\(arcsin|arccos|arctan|sin|cos|tan|ln|lg|log)\b/gi, '$1')
      .replace(
        /\b(arcsin|arccos|arctan|sin|cos|tan|ln|lg|log)\s*\(\s*([^()]+?)\s*\)/gi,
        (_m, fn: string, arg: string) =>
          `${fn.toLowerCase()}(${arg.replace(/(\d)°/g, '$1')})`
      )
      .replace(
        /\b(arcsin|arccos|arctan|sin|cos|tan|ln|lg|log)\s+(?!\()([0-9a-zA-Zπ/]+°?)/gi,
        (_m, fn: string, arg: string) =>
          `${fn.toLowerCase()}(${arg.replace(/°$/, '')})`
      )
      .replace(
        /\b(ln|lg|log)(\d+(?:\.\d+)?)\b/gi,
        (_m, fn: string, num: string) => `${fn.toLowerCase()}(${num})`
      );
  
    s = s
      .replace(/\\pi\b/g, 'π')
      .replace(/(^|[^a-zA-ZåäöÅÄÖ])pi(?![a-zA-ZåäöÅÄÖ])/gi, '$1π')
      .replace(/\\pm\b/g, '±')
      .replace(/\\infty\b/g, '∞')
      .replace(/²/g, '^2')
      .replace(/³/g, '^3')
      .replace(/⁴/g, '^4');
  
      s = s.replace(/\\cdot|\\times|[×⋅∙]/g, '·');
      s = s.replace(
        /([0-9π])\s+(?!(?:och|samt|eller|alt|dvs)\b|[a-hA-H]\s*[.):])([a-zA-Z])/gi,
        '$1$2'
      );
    
      return s.replace(/\s+/g, ' ').trim();
  }
  
  function unwrapAlternativeParens(raw: string): string {
    let s = raw;
    const startRe = /\(\s*(?:eller|alt\.?)\s+/gi;
    let match: RegExpExecArray | null;
  
    while ((match = startRe.exec(s)) !== null) {
      const openIdx = match.index;
      const contentStart = openIdx + match[0].length;
      let depth = 1;
      let closeIdx = -1;
  
      for (let i = contentStart; i < s.length; i++) {
        if (s[i] === '(') depth++;
        else if (s[i] === ')') {
          depth--;
          if (depth === 0) {
            closeIdx = i;
            break;
          }
        }
      }
  
      if (closeIdx !== -1) {
        const inner = s.slice(contentStart, closeIdx).trim();
        s = `${s.slice(0, openIdx)} eller ${inner} ${s.slice(closeIdx + 1)}`;
        startRe.lastIndex = openIdx + inner.length + 7;
      } else {
        break;
      }
    }
  
    return s;
  }
  
  function normalizeMultiPartAnswer(raw: string): string {
    let s = normalizeArrowsAndSymbols(raw).toLowerCase();
    s = s.replace(/\s*[·•,;|/–-]\s*(?=\d+\s*[.):]|[a-f]\s*[.):])/g, ' ');
    s = s.replace(/(^|\s)(\d+|[a-f])\s*[.):]\s*/g, '$1$2:');
    s = s
      .replace(/\s*:\s*/g, ':')
      .replace(/\s*([=≈+\-*/^()±⇔⇒⇐≤≥])\s*/g, '$1')
      .replace(/[.!;:,]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  
    return s;
  }
  
  function extractLabeledSubParts(
    raw: string
  ): Array<{ label: string; value: string }> | null {
    const norm = normalizeArrowsAndSymbols(raw);
    const markerRe =
      /(?:^|[\s;|/·•–-]|,(?=[a-fA-F]\s*[.):]))([a-fA-F]|\d+)\s*[.):](?![0-9])\s*/g;
  
    const matches: Array<{
      label: string;
      markerStart: number;
      contentStart: number;
    }> = [];
  
    let m: RegExpExecArray | null;
    while ((m = markerRe.exec(norm)) !== null) {
      matches.push({
        label: m[1].toLowerCase(),
        markerStart: m.index,
        contentStart: m.index + m[0].length,
      });
    }
  
    if (matches.length < 2) return null;
  
    const parts: Array<{ label: string; value: string }> = [];
    for (let i = 0; i < matches.length; i++) {
      const start = matches[i].contentStart;
      const end =
        i + 1 < matches.length ? matches[i + 1].markerStart : norm.length;
      const val = norm
        .slice(start, end)
        .replace(/^[,;·•|/–-]+\s*/, '')
        .replace(/\s*[,;·•|/–-]+$/, '')
        .trim();
      if (!val) return null;
      parts.push({ label: matches[i].label, value: val });
    }
  
    return parts;
  }
  
  function stripAnswerLabel(raw: string): string {
    return raw
      .replace(/^(svar|kortfacit)\s*:\s*/i, '')
      .replace(
        /^(?:maximal|minimal|största|minsta)?\s*(?:arean?|volymen?|omkretsen?|sträckan?|höjden?|bredden?|längden?|radien?|värdet|svaret)\s*(?:är|=|:)\s*/i,
        ''
      )
      .replace(/^[a-zA-Z]'?\([^()]+\)\s*[=≈≃]\s*/, '')
      .replace(/^[a-zA-Z](?:_[0-9a-zA-Z]+|[0-9]+)?\s*[=≈≃]\s*/, '')
      .replace(/^[≈≃]\s*/, '')
      .trim();
  }
  
  function unwrapBalancedParens(raw: string): string {
    let cur = raw.trim();
    while (cur.startsWith('(') && cur.endsWith(')')) {
      let depth = 0;
      let wrapsAll = true;
      let hasTopLevelComma = false;
      for (let i = 0; i < cur.length; i++) {
        if (cur[i] === '(') depth++;
        else if (cur[i] === ')') depth--;
        else if (cur[i] === ',' && depth === 1) hasTopLevelComma = true;
        if (depth === 0 && i < cur.length - 1) {
          wrapsAll = false;
          break;
        }
      }
      if (!wrapsAll || depth !== 0 || hasTopLevelComma) break;
      cur = cur.slice(1, -1).trim();
    }
    return cur;
  }
  function splitAndCleanSubAnswers(raw: string): string {
    const parts: string[] = [];
    let depth = 0;
    let start = 0;
  
    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i];
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (
        depth === 0 &&
        i > 0 &&
        /[a-h]/.test(ch) &&
        raw[i + 1] === ')' &&
        /[\s.;,]/.test(raw[i - 1]) &&
        (i + 2 >= raw.length || /[\s(]/.test(raw[i + 2]))
      ) {
        parts.push(raw.slice(start, i));
        start = i;
      }
    }
    parts.push(raw.slice(start));
  
    return parts
      .map((part) => {
        let p = part.replace(/^[.;,\s]+|[.;,\s]+$/g, '').trim();
        p = unwrapBalancedParens(p);
        p = p.replace(/^(?:\*+)?[a-h](?:\*+)?\s*[.):]\s*/i, '');
        p = stripAnswerLabel(p);
        p = p.replace(/^[.;,\s]+|[.;,\s]+$/g, '').trim();
        p = unwrapBalancedParens(p);
        p = p.replace(/^[.;,\s]+|[.;,\s]+$/g, '').trim();
        return p;
      })
      .filter(Boolean)
      .join('; ');
  }
  
  function normalizeMathCore(raw: string): string {
    let s = normalizeArrowsAndSymbols(raw).toLowerCase();
    s = s.replace(/(\d),(\d)/g, '$1.$2');
    s = splitAndCleanSubAnswers(s);
  
    s = s
      .replace(
        /\((\d+(?:\.\d+)?|[a-z])\)\s*\/\s*\((\d+(?:\.\d+)?|[a-z])\)/g,
        '$1/$2'
      )
      .replace(/\^\((\d+(?:\.\d+)?|[a-z])\)/g, '^$1');
  
    if (
      /^(saknar\s*(reell\s*)?lösning(ar)?|ingen\s*(reell\s*)?lösning|ej\s*definierad)[.!]?$/.test(
        s
      )
    ) {
      return 'saknar_losning';
    }
  
    s = s
    .replace(/\s*([=≈+\-*/^()±⇔⇒⇐≤≥])\s*/g, '$1')
      .replace(/\s*\.\s*/g, '. ')
      .replace(/[.!;:,]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  
    s = s
      .replace(/(\d)[*·]([a-zπ√(])/g, '$1$2')
      .replace(/(\))[*·]([a-z0-9π√(])/g, '$1$2');
  
    s = s.replace(/\^([0-9]+[a-z])\b/g, '^($1)');
  
    return s;
  }
  const MULTI_CHAR_UNIT_RE =
    /(?:kvadratmillimeter|kvadratcentimeter|kvadratdecimeter|kvadratmeter|kvadratkilometer|kubikmillimeter|kubikcentimeter|kubikdecimeter|kubikmeter|kubikkilometer|mm\^2|cm\^2|dm\^2|m\^2|km\^2|mm2|cm2|dm2|m2|km2|kvm|mm\^3|cm\^3|dm\^3|m\^3|km\^3|mm3|cm3|dm3|m3|km3|kbm|millimeter|centimeter|decimeter|kilometer|meter|mm|cm|dm|km|mil|hektar|ha|ar|milligram|hektogram|kilogram|gram|mg|hg|kg|ton|milliliter|centiliter|deciliter|liter|ml|cl|dl|l|sekunder|sek|minuter|min|timmar|timme|tim|dygn|år|kronor|kr|öre|stycken|st|m\/sek|m\/s|km\/h|km\/tim|l\/min|l\/sek|l\/s|l\/tim|l\/h|ml\/min|ml\/sek|ml\/s|g\/cm\^3|g\/cm3|kg\/m\^3|kg\/m3|kr\/st|kr\/kg|kr\/hg|kr\/g|kr\/m|kr\/l|kr\/tim|kr\/h|kr\/min|kr\/mån|kr\/år|°c\/minut|°c\/min|c\/minut|c\/min|°c\/sekund|°c\/sek|c\/sekund|c\/sek|°c\/s|c\/s|°c\/timme|°c\/tim|c\/timme|c\/tim|°c\/h|c\/h|°f\/min|f\/min|°f\/sek|f\/sek|°f\/s|f\/s|°f\/tim|f\/tim|°f\/h|f\/h|grader\/minut|grader\/min|grader\/sekund|grader\/sek|grader\/s|grader\/timme|grader\/tim|grader\/h|°\/minut|°\/min|°\/sekund|°\/sek|°\/s|°\/timme|°\/tim|°\/h|grader\s+celsius|grader\s+fahrenheit|°c|°f|a\.e\.?|ae|areaenheter|v\.e\.?|ve|volymenheter|l\.e\.?|le|längdenheter|grader|grad|°|radianer|rad|%|procentenheter|procent|promille)$/;
  
  function canonicalizeUnit(unit: string): string {
    switch (unit) {
      case 'kvadratmillimeter':
      case 'mm2':
        return 'mm^2';
      case 'kvadratcentimeter':
      case 'cm2':
        return 'cm^2';
      case 'kvadratdecimeter':
      case 'dm2':
        return 'dm^2';
      case 'kvadratmeter':
      case 'kvm':
      case 'm2':
        return 'm^2';
      case 'kvadratkilometer':
      case 'km2':
        return 'km^2';
      case 'kubikmillimeter':
      case 'mm3':
        return 'mm^3';
      case 'kubikcentimeter':
      case 'cm3':
        return 'cm^3';
      case 'kubikdecimeter':
      case 'dm3':
        return 'dm^3';
      case 'kubikmeter':
      case 'kbm':
      case 'm3':
        return 'm^3';
      case 'kubikkilometer':
      case 'km3':
        return 'km^3';
      case 'millimeter':
        return 'mm';
      case 'centimeter':
        return 'cm';
      case 'decimeter':
        return 'dm';
      case 'kilometer':
        return 'km';
      case 'meter':
        return 'm';
      case 'hektar':
        return 'ha';
      case 'milligram':
        return 'mg';
      case 'hektogram':
        return 'hg';
      case 'kilogram':
        return 'kg';
      case 'gram':
        return 'g';
      case 'milliliter':
        return 'ml';
      case 'centiliter':
        return 'cl';
      case 'deciliter':
        return 'dl';
      case 'liter':
        return 'l';
      case 'sekunder':
        return 'sek';
      case 'minuter':
        return 'min';
      case 'timmar':
      case 'timme':
        return 'tim';
      case 'kronor':
        return 'kr';
      case 'stycken':
        return 'st';
      case 'm/sek':
        return 'm/s';
      case 'km/tim':
        return 'km/h';
      case 'l/sek':
        return 'l/s';
      case 'l/tim':
        return 'l/h';
      case 'ml/sek':
        return 'ml/s';
      case 'g/cm3':
        return 'g/cm^3';
      case 'kg/m3':
        return 'kg/m^3';
      case 'kr/tim':
        return 'kr/h';
      case 'grader celsius':
      case '°c':
        return '°c';
      case 'grader fahrenheit':
      case '°f':
        return '°f';
      case '°c/minut':
      case '°c/min':
      case 'c/minut':
      case 'c/min':
        return '°c/min';
      case '°c/sekund':
      case '°c/sek':
      case 'c/sekund':
      case 'c/sek':
      case '°c/s':
      case 'c/s':
        return '°c/s';
      case '°c/timme':
      case '°c/tim':
      case 'c/timme':
      case 'c/tim':
      case '°c/h':
      case 'c/h':
        return '°c/h';
      case '°f/min':
      case 'f/min':
        return '°f/min';
      case '°f/sek':
      case 'f/sek':
      case '°f/s':
      case 'f/s':
        return '°f/s';
      case '°f/tim':
      case 'f/tim':
      case '°f/h':
      case 'f/h':
        return '°f/h';
      case 'grader/minut':
      case 'grader/min':
      case '°/minut':
      case '°/min':
        return '°/min';
      case 'grader/sekund':
      case 'grader/sek':
      case 'grader/s':
      case '°/sekund':
      case '°/sek':
      case '°/s':
        return '°/s';
      case 'grader/timme':
      case 'grader/tim':
      case 'grader/h':
      case '°/timme':
      case '°/tim':
      case '°/h':
        return '°/h';
      case 'a.e.':
      case 'a.e':
      case 'ae':
      case 'areaenheter':
        return 'a.e.';
      case 'v.e.':
      case 'v.e':
      case 've':
      case 'volymenheter':
        return 'v.e.';
      case 'l.e.':
      case 'l.e':
      case 'le':
      case 'längdenheter':
        return 'l.e.';
      case 'grader':
      case 'grad':
        return '°';
      case 'radianer':
        return 'rad';
      case 'procent':
        return '%';
      default:
        return unit;
    }
  }
  
  function areUnitsCompatible(studentUnit: string, facitUnit: string): boolean {
    if (!studentUnit || !facitUnit || studentUnit === facitUnit) {
      return true;
    }
  
    const degreeAliases: Record<string, string[]> = {
      '°c': ['°'],
      '°f': ['°'],
      '°c/min': ['°/min'],
      '°f/min': ['°/min'],
      '°c/s': ['°/s'],
      '°f/s': ['°/s'],
      '°c/h': ['°/h'],
      '°f/h': ['°/h'],
    };
  
    if (
      degreeAliases[facitUnit]?.includes(studentUnit) ||
      degreeAliases[studentUnit]?.includes(facitUnit)
    ) {
      return true;
    }
  
    return false;
  }
  
  function splitValueAndUnit(s: string): { value: string; unit: string } {
    const trimmed = s.trim();
  
    const parenUnitMatch = trimmed.match(/^(.+?)\s*[\[(]([^\[\]()]+)[\])]$/);
    if (parenUnitMatch) {
      const valCandidate = parenUnitMatch[1].trim();
      const unitCandidate = parenUnitMatch[2].trim();
      const exactUnitMatch = unitCandidate.match(MULTI_CHAR_UNIT_RE);
      if (
        exactUnitMatch &&
        exactUnitMatch[0] === unitCandidate &&
        valCandidate.length > 0
      ) {
        return {
          value: valCandidate,
          unit: canonicalizeUnit(unitCandidate),
        };
      }
    }
  
    const match = trimmed.match(MULTI_CHAR_UNIT_RE);
    if (match && match.index !== undefined && match.index > 0) {
      const valuePart = trimmed.slice(0, match.index).trim();
      const prevChar = valuePart[valuePart.length - 1];
      const unitStartsWithSymbol = /^[°%]/.test(match[0]);
      const prevIsEulerE =
        prevChar === 'e' &&
        (valuePart.length === 1 ||
          !/[a-zA-ZåäöÅÄÖ]/.test(valuePart[valuePart.length - 2]));
      if (
        prevChar &&
        (unitStartsWithSymbol ||
          prevIsEulerE ||
          !/[a-zA-ZåäöÅÄÖ]/.test(prevChar))
      ) {
        return { value: valuePart, unit: canonicalizeUnit(match[0]) };
      }
    }
    return { value: trimmed, unit: '' };
  }
  
  function stripOuterParens(s: string): string {
    let cur = s.trim();
    while (cur.startsWith('(') && cur.endsWith(')')) {
      let depth = 0;
      let wrapsAll = true;
      for (let i = 0; i < cur.length; i++) {
        if (cur[i] === '(') depth++;
        else if (cur[i] === ')') depth--;
        if (depth === 0 && i < cur.length - 1) {
          wrapsAll = false;
          break;
        }
      }
      if (!wrapsAll || depth !== 0) break;
      cur = cur.slice(1, -1).trim();
    }
    return cur;
  }
  
  function classifyVerdict(
    text: string
  ): 'yes' | 'no' | 'sometimes' | null {
    const hasNegation = /\b(?:inte|ej|aldrig|falskt|fel|nej)\b/.test(text);
    const hasConditional =
      /\b(?:ibland|endast|bara\s+om|inte\s+alltid|ej\s+alltid)\b/.test(text);
  
    if (hasConditional) {
      return 'sometimes';
    }
  
    if (
      hasNegation &&
      /(?:^nej\b|\bfalskt\b|\bfel\b|(?:det|påståendet)\s+(?:stämmer|gäller)\s+(?:inte|ej|aldrig)|\b(?:stämmer|gäller)\s+(?:inte|ej|aldrig)\b|\baldrig\b)/.test(
        text
      )
    ) {
      return 'no';
    }
  
    if (
      !hasNegation &&
      /(?:^ja\b|\bsant\b|\brätt\b|(?:det|påståendet)\s+(?:stämmer|gäller)|\b(?:stämmer|gäller)(?:\s+alltid)?\b)/.test(
        text
      )
    ) {
      return 'yes';
    }
  
    return null;
  }
  
  function checkReasoningWithFormula(
    studentNormalized: string,
    facitNormalized: string
  ): boolean {
    const facitVerdict = classifyVerdict(facitNormalized);
    const studentVerdict = classifyVerdict(studentNormalized);
  
    if (!facitVerdict || facitVerdict !== studentVerdict) {
      return false;
    }
  
    const mathTokens = facitNormalized
      .split(/[\s.,;:()]+/)
      .filter((tok) => /[0-9^√π/=]/.test(tok) && tok.length >= 2);
  
    if (mathTokens.length === 0) return true;
  
    const compactStudent = studentNormalized.replace(/\s+/g, '');
    return mathTokens.every((tok) =>
      compactStudent.includes(tok.replace(/\s+/g, ''))
    );
  }
  
  // ============================================================================
  // NUMERISK & ALGEBRAISK UTTRYCKSUTVÄRDERING
  // ============================================================================
  
  const KNOWN_FN_PREFIXES = [
    'arcsin(',
    'arccos(',
    'arctan(',
    'asin(',
    'acos(',
    'atan(',
    'sqrt(',
    'abs(',
    'exp(',
    'sin(',
    'cos(',
    'tan(',
    'ln(',
    'lg(',
    'log(',
  ] as const;
  
  function evalMathExpression(
    expr: string,
    vars: Record<string, number> = {}
  ): number | null {
    const prepared = expr
      .replace(/√\(/g, 'sqrt(')
      .replace(/√(\d+(?:\.\d+)?|[a-zA-Z])/g, 'sqrt($1)')
      .replace(/π/g, 'pi')
      .replace(/·/g, '*')
      .replace(/\s+/g, '');
  
    if (!prepared || !/^[0-9+\-*/^().a-zA-Z]+$/.test(prepared)) {
      return null;
    }
  
    let pos = 0;
  
    const canStartImplicitFactor = (idx: number): boolean => {
      if (idx >= prepared.length) return false;
      const ch = prepared[idx];
      return ch === '(' || /[a-zA-Z]/.test(ch);
    };
  
    const parseExpression = (): number => {
      let left = parseTerm();
      while (pos < prepared.length) {
        const ch = prepared[pos];
        if (ch === '+') {
          pos++;
          left += parseTerm();
        } else if (ch === '-') {
          pos++;
          left -= parseTerm();
        } else {
          break;
        }
      }
      return left;
    };
  
    
  
    
  
    const parseTerm = (): number => {
      let left = parseUnary();
      while (pos < prepared.length) {
        const ch = prepared[pos];
        if (ch === '*') {
          pos++;
          left *= parseUnary();
        } else if (ch === '/') {
          pos++;
          const right = parseUnary();
          if (right === 0) return Number.NaN;
          left /= right;
        } else if (canStartImplicitFactor(pos)) {
            const prevPos = pos;
            left *= parseUnary();
            if (pos === prevPos) return Number.NaN;
          } else {
          break;
        }
      }
      return left;
    };
  
    const parseUnary = (): number => {
      if (prepared[pos] === '+') {
        pos++;
        return parseUnary();
      }
      if (prepared[pos] === '-') {
        pos++;
        return -parseUnary();
      }
      return parsePower();
    };
  
    const parsePower = (): number => {
      const base = parsePrimary();
      if (pos < prepared.length && prepared[pos] === '^') {
        pos++;
        const exp = parseUnary();
        return Math.pow(base, exp);
      }
      return base;
    };
  
    const parsePrimary = (): number => {
      if (
        prepared.startsWith('pi', pos) &&
        (pos + 2 >= prepared.length || !/[a-zA-Z]/.test(prepared[pos + 2]))
      ) {
        pos += 2;
        return Math.PI;
      }
  
      for (const fnPrefix of KNOWN_FN_PREFIXES) {
        if (prepared.startsWith(fnPrefix, pos)) {
          pos += fnPrefix.length;
          const inner = parseExpression();
          if (prepared[pos] !== ')') return Number.NaN;
          pos++;
          switch (fnPrefix) {
            case 'arcsin(':
            case 'asin(':
              return Math.asin(inner);
            case 'arccos(':
            case 'acos(':
              return Math.acos(inner);
            case 'arctan(':
            case 'atan(':
              return Math.atan(inner);
            case 'sqrt(':
              return Math.sqrt(inner);
            case 'abs(':
              return Math.abs(inner);
            case 'exp(':
              return Math.exp(inner);
            case 'sin(':
              return Math.sin(inner);
            case 'cos(':
              return Math.cos(inner);
            case 'tan(':
              return Math.tan(inner);
            case 'ln(':
              return Math.log(inner);
            case 'lg(':
            case 'log(':
              return Math.log10(inner);
          }
        }
      }
  
      if (prepared[pos] === '(') {
        pos++;
        const inner = parseExpression();
        if (prepared[pos] !== ')') return Number.NaN;
        pos++;
        return inner;
      }
  
      const numMatch = prepared.slice(pos).match(/^\d+(?:\.\d+)?/);
      if (numMatch) {
        pos += numMatch[0].length;
        return Number(numMatch[0]);
      }
  
      if (/[a-zA-Z]/.test(prepared[pos])) {
        const varName = prepared[pos];
        pos += 1;
        if (Object.prototype.hasOwnProperty.call(vars, varName)) {
          return vars[varName];
        }
        if (varName === 'e') {
          return Math.E;
        }
        return Number.NaN;
      }
  
      return Number.NaN;
    };
  
    const result = parseExpression();
    if (pos !== prepared.length || !Number.isFinite(result)) {
      return null;
    }
    return result;
  }
  
  function tryEvalSimpleNumeric(expr: string): number | null {
    return evalMathExpression(expr, {});
  }
  
  const TEST_VAR_VALUES = [
    0.37,
    1.43,
    2.71,
    -0.63,
    -1.89,
    3.17,
    0.19,
    -2.41,
    4.13,
    -0.27,
    1.91,
    -3.37,
  ];
  
  function extractCandidateVariables(expr: string): string[] {
    const stripped = expr
      .replace(
        /\b(?:arcsin|arccos|arctan|asin|acos|atan|sqrt|abs|exp|sin|cos|tan|ln|lg|log|pi)\b/g,
        ''
      )
      .replace(/[^a-zA-Z]/g, '');
  
    const vars = new Set<string>();
    for (const ch of stripped) {
      if (ch !== 'e') {
        vars.add(ch);
      }
    }
    return Array.from(vars);
  }
  
  function areAlgebraicallyEquivalent(
    studentExpr: string,
    facitExpr: string
  ): boolean {
    if (
      /[,;⇔⇒⇐≈]/.test(studentExpr) ||
      /[,;⇔⇒⇐≈]/.test(facitExpr)
    ) {
      return false;
    }
  
    const toZeroForm = (s: string): string | null => {
      const parts = s.split('=');
      if (parts.length === 1) return s;
      if (parts.length === 2 && parts[0].trim() && parts[1].trim()) {
        return `(${parts[0].trim()})-(${parts[1].trim()})`;
      }
      return null;
    };
  
    const sZero = toZeroForm(studentExpr);
    const fZero = toZeroForm(facitExpr);
    if (!sZero || !fZero) return false;
  
    const isEquation = studentExpr.includes('=') && facitExpr.includes('=');
    if (studentExpr.includes('=') !== facitExpr.includes('=')) {
      return false;
    }
  
    const varNames = Array.from(
      new Set([
        ...extractCandidateVariables(sZero),
        ...extractCandidateVariables(fZero),
      ])
    );
  
    if (varNames.length === 0 || varNames.length > 4) {
      return false;
    }
  
    let validMatches = 0;
    let ratioEstimate: number | null = null;
  
    for (let sampleIdx = 0; sampleIdx < TEST_VAR_VALUES.length; sampleIdx++) {
      const vars: Record<string, number> = {};
      for (let vIdx = 0; vIdx < varNames.length; vIdx++) {
        const val =
          TEST_VAR_VALUES[(sampleIdx + vIdx * 3) % TEST_VAR_VALUES.length] +
          vIdx * 0.11;
        vars[varNames[vIdx]] = val;
      }
  
      const sVal = evalMathExpression(sZero, vars);
      const fVal = evalMathExpression(fZero, vars);
  
      if ((sVal === null) !== (fVal === null)) {
        continue;
      }
      if (sVal === null || fVal === null) {
        continue;
      }
  
      if (isEquation) {
        if (Math.abs(fVal) < 1e-8) {
          if (Math.abs(sVal) > 1e-6) return false;
          validMatches++;
          continue;
        }
        const r = sVal / fVal;
        if (!Number.isFinite(r) || Math.abs(r) < 1e-8) return false;
        if (ratioEstimate === null) {
          ratioEstimate = r;
        } else if (
          Math.abs(r - ratioEstimate) >
          1e-5 * Math.max(1, Math.abs(ratioEstimate))
        ) {
          return false;
        }
        validMatches++;
      } else {
        const tol = 1e-6 * Math.max(1, Math.abs(fVal));
        if (Math.abs(sVal - fVal) > tol) {
          return false;
        }
        validMatches++;
      }
    }
  
    return validMatches >= 6;
  }
  
  function getNumericTolerance(facitExpr: string, facitNum: number): number {
    let halfUlp = 0;
    const decMatch = facitExpr.trim().match(/^-?\d+\.(\d+)$/);
    if (decMatch) {
      halfUlp = 0.5 * Math.pow(10, -decMatch[1].length);
    }
    return Math.max(1e-4, Math.abs(facitNum) * 1e-3, halfUlp);
  }
  
  function extractSubItemValues(multiNormalized: string): string[] | null {
    const parts = multiNormalized
      .split(/(?=(?:^|\s)(?:\d+|[a-f]):)/)
      .map((p) => p.trim())
      .filter((p) => /^(?:\d+|[a-f]):/.test(p));
  
    if (parts.length < 2) return null;
    return parts.map((p) => p.replace(/^(?:\d+|[a-f]):/, '').trim());
  }
  
  function splitTopLevelItems(str: string): string[] {
    const parts: string[] = [];
    let depth = 0;
    let current = '';
  
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === '(') {
        depth++;
        current += ch;
        continue;
      }
      if (ch === ')') {
        depth = Math.max(0, depth - 1);
        current += ch;
        continue;
      }
      if (depth === 0 && (ch === ',' || ch === ';')) {
        if (current.trim()) parts.push(current.trim());
        current = '';
        continue;
      }
      if (depth === 0) {
        const rest = str.slice(i);
        const wordSep = rest.match(/^\s+(?:och|samt)\s+/i);
        if (wordSep) {
          if (current.trim()) parts.push(current.trim());
          current = '';
          i += wordSep[0].length - 1;
          continue;
        }
      }
      current += ch;
    }
  
    if (current.trim()) parts.push(current.trim());
    return parts;
  }
  
  function areSingleMathItemsEquivalent(
    studentCoreItem: string,
    facitCoreItem: string
  ): boolean {
    if (studentCoreItem === facitCoreItem) return true;
  
    let studentWU = splitValueAndUnit(studentCoreItem);
    let facitWU = splitValueAndUnit(facitCoreItem);
  
    if (
      (facitWU.unit === '°c' || facitWU.unit === '°f') &&
      !studentWU.unit &&
      studentWU.value.endsWith(facitWU.unit[1]) &&
      studentWU.value.length > 1 &&
      /[0-9)]/.test(studentWU.value[studentWU.value.length - 2])
    ) {
      studentWU = {
        value: studentWU.value.slice(0, -1).trim(),
        unit: facitWU.unit,
      };
    } else if (
      (studentWU.unit === '°c' || studentWU.unit === '°f') &&
      !facitWU.unit &&
      facitWU.value.endsWith(studentWU.unit[1]) &&
      facitWU.value.length > 1 &&
      /[0-9)]/.test(facitWU.value[facitWU.value.length - 2])
    ) {
      facitWU = {
        value: facitWU.value.slice(0, -1).trim(),
        unit: studentWU.unit,
      };
    }
  
    if (!areUnitsCompatible(studentWU.unit, facitWU.unit)) {
      return false;
    }
  
    const studentVal = stripOuterParens(studentWU.value);
    const facitVal = stripOuterParens(facitWU.value);
    if (studentVal === facitVal) return true;
  
    const studentValNum = tryEvalSimpleNumeric(studentVal);
    const facitValNum = tryEvalSimpleNumeric(facitVal);
    if (studentValNum !== null && facitValNum !== null) {
      const diff = Math.abs(studentValNum - facitValNum);
      const tol = getNumericTolerance(facitVal, facitValNum);
      if (diff <= tol) return true;
    }
  
    if (areAlgebraicallyEquivalent(studentVal, facitVal)) {
      return true;
    }
  
    return false;
  }
  
  
  
  function parseNamedAssignments(
    raw: string
  ): Array<{ varName: string; value: string }> | null {
    const withoutDollars = raw
      .replace(/\$+/g, '')
      .replace(/[*_`]+/g, '')
      .replace(/\\(?:text|mathrm|mbox)\{([^}]*)\}/g, ' $1 ')
      .replace(/\\[\s,;!]+|~/g, ' ')
      .replace(/[\u00A0\u200B-\u200D\uFEFF]/g, ' ')
      .replace(/^(?:svar|kortfacit|konstanterna|värdena)\s*:\s*/i, '')
      .replace(/\.\s+[A-ZÅÄÖa-zåäö][\s\S]*$/, '')
      .trim();
  
    const unwrapped = normalizeArrowsAndSymbols(withoutDollars).replace(
      /(\d),(\d)/g,
      '$1.$2'
    );
  
    const rawParts = unwrapped
      .split(
        /\r?\n|\s*(?:&|;|\boch\b|\bsamt\b)\s*|\s+(?=[a-zA-ZåäöÅÄÖ](?:_\{?[0-9a-zA-Z]+\}?|[0-9]+)?\s*=)/i
      )
      .flatMap((chunk) => splitTopLevelItems(chunk))
      .map((p) => p.trim())
      .filter(Boolean);
  
    if (rawParts.length < 2) return null;
  
    const assignments: Array<{ varName: string; value: string }> = [];
    for (const part of rawParts) {
      const m = part.match(
        /^([a-zA-ZåäöÅÄÖ](?:_\{?[0-9a-zA-Z]+\}?|[0-9]+)?)\s*=\s*(.+)$/
      );
      if (!m) return null;
      const varName = m[1].toLowerCase().replace(/[{}]/g, '');
      const val = normalizeMathCore(m[2]);
      if (!val) return null;
      assignments.push({ varName, value: val });
    }
  
    const uniqueVars = new Set(assignments.map((a) => a.varName));
    if (uniqueVars.size !== assignments.length) return null;
  
    return assignments;
  }
  
  function splitRootSet(raw: string): string[] {
    const unwrapped = normalizeArrowsAndSymbols(raw).replace(
      /(\d),(\d)/g,
      '$1.$2'
    );
    const rawParts = splitTopLevelItems(unwrapped);
  
    const items: string[] = [];
    for (const part of rawParts) {
      const core = normalizeMathCore(part);
      if (!core) continue;
  
      if (core.includes('±')) {
        const plusForm = normalizeMathCore(
          core.replace(/±/g, '+').replace(/^\+/, '')
        );
        const minusForm = normalizeMathCore(core.replace(/±/g, '-'));
        if (plusForm) items.push(plusForm);
        if (minusForm) items.push(minusForm);
      } else {
        items.push(core);
      }
    }
  
    return items;
  }
  
  const PROSE_KEYWORD_STEMS = [
    'grad',
    'koefficient',
    'medelvärde',
    'median',
    'typvärde',
    'variationsbredd',
    'standardavvikelse',
    'area',
    'volym',
    'omkrets',
    'radie',
    'höjd',
    'bredd',
    'längd',
    'summa',
    'kvot',
    'differens',
    'produkt',
    'lutning',
    'riktningskoefficient',
    'konstantterm',
    'period',
    'amplitud',
    'förskjutning',
    'maximivärde',
    'minimivärde',
    'sannolikhet',
    'andel',
    'antal',
  ] as const;
  
  function findKeywordStem(text: string): string | null {
    const lower = text.toLowerCase();
    for (const stem of PROSE_KEYWORD_STEMS) {
      if (lower.includes(stem)) return stem;
    }
    return null;
  }
  
  function extractStudentSubSegments(studentRaw: string): string[] {
    const norm = normalizeArrowsAndSymbols(studentRaw).replace(
      /(\d),(\d)/g,
      '$1.$2'
    );
    const labeled = extractLabeledSubParts(norm);
    const baseChunks = labeled ? labeled.map((p) => p.value) : [norm];
  
    const segments: string[] = [];
    for (const chunk of baseChunks) {
      const items = splitTopLevelItems(chunk);
      for (const item of items) {
        const trimmed = item.replace(/[.!;:,]+$/, '').trim();
        if (!trimmed) continue;
        segments.push(trimmed);
  
        const colonIdx = trimmed.indexOf(':');
        if (colonIdx !== -1 && colonIdx < trimmed.length - 1) {
          const afterColon = trimmed.slice(colonIdx + 1).trim();
          if (afterColon) segments.push(afterColon);
        }
  
        const fnEqMatch = trimmed.match(
          /^(?:[a-zA-Z]'?\([^()]+\)|y)\s*=\s*(.+)$/
        );
        if (fnEqMatch && fnEqMatch[1].trim()) {
          segments.push(fnEqMatch[1].trim());
        }
  
        const trailingAssign = trimmed.match(
          /^[a-zA-ZåäöÅÄÖ]{2,}\s+([a-zA-Z](?:_[0-9a-zA-Z]+)?\s*=\s*.+)$/
        );
        if (trailingAssign && trailingAssign[1].trim()) {
          segments.push(trailingAssign[1].trim());
        }
      }
    }
  
    return segments;
  }
  const INLINE_MEASUREMENT_RE =
    /([+-]?\d+(?:\.\d+)?)\s*(kvadratmillimeter|kvadratcentimeter|kvadratdecimeter|kvadratmeter|kvadratkilometer|kubikmillimeter|kubikcentimeter|kubikdecimeter|kubikmeter|kubikkilometer|mm\^2|cm\^2|dm\^2|m\^2|km\^2|mm2|cm2|dm2|m2|km2|kvm|mm\^3|cm\^3|dm\^3|m\^3|km\^3|mm3|cm3|dm3|m3|km3|kbm|millimeter|centimeter|decimeter|kilometer|meter|mm|cm|dm|km|mil|hektar|ha|ar|milligram|hektogram|kilogram|gram|mg|hg|kg|ton|milliliter|centiliter|deciliter|liter|ml|cl|dl|l|sekunder|sek|minuter|min|timmar|timme|tim|h|dygn|år|kronor|kr|öre|stycken|st|m\/sek|m\/s|km\/h|km\/tim|l\/min|l\/sek|l\/s|l\/tim|l\/h|ml\/min|ml\/sek|ml\/s|g\/cm\^3|g\/cm3|kg\/m\^3|kg\/m3|kr\/st|kr\/kg|kr\/hg|kr\/g|kr\/m|kr\/l|kr\/tim|kr\/h|kr\/min|kr\/mån|kr\/år|°c|°f|a\.e\.?|ae|areaenheter|v\.e\.?|ve|volymenheter|l\.e\.?|le|längdenheter|grader|grad|°|radianer|rad|%|procentenheter|procent|promille)(?=$|[\s.,;:!?()[\]=≈+\-*/<>])/gi;
  
  interface ExtractedMeasurement {
    num: number;
    numStr: string;
    unit: string;
    start: number;
    end: number;
    inParens: boolean;
  }
  
  function normalizeProseUnit(rawUnit: string): string {
    const lower = rawUnit.toLowerCase();
    if (lower === 'h') return 'tim';
    return canonicalizeUnit(lower);
  }
  
  function extractProseMeasurements(
    normalizedText: string
  ): ExtractedMeasurement[] {
    const results: ExtractedMeasurement[] = [];
    INLINE_MEASUREMENT_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
  
    while ((m = INLINE_MEASUREMENT_RE.exec(normalizedText)) !== null) {
      const numStr = m[1];
      const num = Number(numStr);
      if (!Number.isFinite(num)) continue;
  
      let depth = 0;
      for (let i = 0; i < m.index; i++) {
        if (normalizedText[i] === '(') depth++;
        else if (normalizedText[i] === ')') depth = Math.max(0, depth - 1);
      }
  
      results.push({
        num,
        numStr,
        unit: normalizeProseUnit(m[2]),
        start: m.index,
        end: m.index + m[0].length,
        inParens: depth > 0,
      });
    }
  
    return results;
  }
  
  function checkProseMeasurementGroups(
    studentRaw: string,
    facitRaw: string
  ): boolean {
    const facitNorm = normalizeArrowsAndSymbols(facitRaw)
      .replace(/(\d),(\d)/g, '$1.$2')
      .toLowerCase();
    const studentNorm = normalizeArrowsAndSymbols(studentRaw)
      .replace(/(\d),(\d)/g, '$1.$2')
      .toLowerCase();
  
    // Kräv att facit är en textmening (minst två ord utöver enheter)
    const proseWords = (facitNorm.match(/[a-zåäö]{3,}/g) ?? []).filter(
      (w) =>
        ![
          'mm',
          'cm',
          'dm',
          'km',
          'mil',
          'mg',
          'hg',
          'kg',
          'ton',
          'ml',
          'cl',
          'dl',
          'sek',
          'sekunder',
          'min',
          'minuter',
          'tim',
          'timme',
          'timmar',
          'dygn',
          'kronor',
          'öre',
          'grader',
          'radianer',
          'procent',
          'promille',
          'meter',
          'centimeter',
          'millimeter',
          'kilometer',
          'gram',
          'kilogram',
          'liter',
          'deciliter',
          'centiliter',
          'milliliter',
        ].includes(w)
    );
    if (proseWords.length < 2) return false;
  
    const facitMeas = extractProseMeasurements(facitNorm);
    if (facitMeas.length < 2) return false;
  
    // Gruppera likvärdiga alternativ (t.ex. "4 km ... (2 km före stugan)" eller "1.65 h = 99 minuter")
    const groups: Array<Array<{ num: number; numStr: string; unit: string }>> = [
      [{ num: facitMeas[0].num, numStr: facitMeas[0].numStr, unit: facitMeas[0].unit }],
    ];
  
    for (let i = 1; i < facitMeas.length; i++) {
      const prev = facitMeas[i - 1];
      const curr = facitMeas[i];
      const between = facitNorm.slice(prev.end, curr.start);
  
      const isParenAlt =
        curr.inParens &&
        !prev.inParens &&
        !/[,;]|(?:\boch\b|\bsamt\b)/.test(between);
      const isEqualityAlt = /^\s*(?:[=≈]|eller|alt\.?)\s*$/.test(between);
  
      if (isParenAlt || isEqualityAlt) {
        groups[groups.length - 1].push({
          num: curr.num,
          numStr: curr.numStr,
          unit: curr.unit,
        });
      } else {
        groups.push([
          { num: curr.num, numStr: curr.numStr, unit: curr.unit },
        ]);
      }
    }
  
    if (groups.length < 2) return false;
  
    const studentMeas = extractProseMeasurements(studentNorm);
    const allStudentNums = Array.from(
      studentNorm.matchAll(/(?<![a-z0-9_.])([+-]?\d+(?:\.\d+)?)(?![a-z0-9_.])/g)
    )
      .map((m) => Number(m[1]))
      .filter((n) => Number.isFinite(n));
  
    if (studentMeas.length === 0 && allStudentNums.length < groups.length) {
      return false;
    }
  
    // Kontrollera att eleven inte angett något extra mått med fel värde/enhet
    if (studentMeas.length > 0) {
      const allStudentMeasValid = studentMeas.every((sm) =>
        groups.some((grp) =>
          grp.some(
            (alt) =>
              areUnitsCompatible(sm.unit, alt.unit) &&
              Math.abs(sm.num - alt.num) <=
                getNumericTolerance(alt.numStr, alt.num)
          )
        )
      );
      if (!allStudentMeasValid) return false;
    }
  
    // Varje efterfrågad storhet (grupp) måste ha minst en träff i elevsvaret
    return groups.every((grp) => {
      const matchedWithUnit = studentMeas.some((sm) =>
        grp.some(
          (alt) =>
            areUnitsCompatible(sm.unit, alt.unit) &&
            Math.abs(sm.num - alt.num) <=
              getNumericTolerance(alt.numStr, alt.num)
        )
      );
      if (matchedWithUnit) return true;
  
      // Tillåt om eleven utelämnat enheten på ett av talen men skrivit rätt siffervärde
      if (studentMeas.length >= 1) {
        return allStudentNums.some((n) =>
          grp.some(
            (alt) =>
              Math.abs(n - alt.num) <= getNumericTolerance(alt.numStr, alt.num)
          )
        );
      }
  
      return false;
    });
  }
  
  function checkMultiFactProseAnswer(
    studentRaw: string,
    facitRaw: string
  ): boolean {
    const facitNorm = normalizeArrowsAndSymbols(facitRaw).replace(
      /(\d),(\d)/g,
      '$1.$2'
    );
  
    const sentences = facitNorm
      .split(/(?:\.\s+(?=[A-ZÅÄÖ0-9])|;\s*)/)
      .map((s) => s.replace(/\.+$/, '').trim())
      .filter(Boolean);
  
    const subClauses: string[] = [];
    for (const sent of sentences) {
      for (const item of splitTopLevelItems(sent)) {
        if (item.trim()) subClauses.push(item.trim());
      }
    }
  
    if (subClauses.length < 2) return false;
  
    interface FactReq {
      kind: 'expr' | 'assign' | 'number';
      expr?: string;
      varName?: string;
      numVal?: number;
      numStr?: string;
      keywordStem?: string | null;
    }
  
    const requirements: FactReq[] = [];
  
    for (const clause of subClauses) {
      const fnEqMatch = clause.match(
        /([a-zA-Z]'?\([^()]+\)|y)\s*=\s*([^,;.]+)$/
      );
      if (fnEqMatch && extractCandidateVariables(fnEqMatch[2]).length > 0) {
        requirements.push({
          kind: 'expr',
          expr: fnEqMatch[2].trim(),
        });
        continue;
      }
  
      const assignMatch = clause.match(
        /(?:^|[\s:])([a-zA-Z])(?:_[0-9a-zA-Z]+)?\s*=\s*([+-]?\d+(?:\.\d+)?(?:\/[+-]?\d+(?:\.\d+)?)?|[^,;.()]+)$/
      );
      if (assignMatch) {
        const varName = assignMatch[1].toLowerCase();
        const rhsRaw = assignMatch[2].trim();
        const numVal = tryEvalSimpleNumeric(normalizeMathCore(rhsRaw));
        if (numVal !== null) {
          requirements.push({
            kind: 'assign',
            varName,
            numVal,
            numStr: rhsRaw,
          });
          continue;
        }
        if (extractCandidateVariables(rhsRaw).length > 0) {
          requirements.push({
            kind: 'expr',
            expr: rhsRaw,
          });
          continue;
        }
      }
  
      const numMatches = Array.from(
        clause.matchAll(/(?<![a-zA-Z0-9_.])([+-]?\d+(?:\.\d+)?)(?![a-zA-Z0-9_.])/g)
      );
      if (numMatches.length === 1) {
        const numStr = numMatches[0][1];
        const numVal = Number(numStr);
        if (Number.isFinite(numVal)) {
          const prefixText = clause.slice(0, numMatches[0].index ?? 0);
          requirements.push({
            kind: 'number',
            numVal,
            numStr,
            keywordStem: findKeywordStem(prefixText),
          });
        }
      }
    }
  
    if (requirements.length < 2) return false;
  
    const studentSegments = extractStudentSubSegments(studentRaw);
    if (studentSegments.length === 0) return false;
  
    for (const req of requirements) {
      if (req.kind === 'expr' && req.expr) {
        const facitExprCore = normalizeMathCore(req.expr);
        const matched = studentSegments.some((seg) => {
          const segCore = normalizeMathCore(seg);
          return (
            segCore === facitExprCore ||
            areAlgebraicallyEquivalent(segCore, facitExprCore)
          );
        });
        if (!matched) return false;
      } else if (
        req.kind === 'assign' &&
        req.varName &&
        req.numVal !== undefined
      ) {
        const tol = getNumericTolerance(req.numStr ?? '', req.numVal);
        const matched = studentSegments.some((seg) => {
          const segLower = seg.toLowerCase();
          const m = segLower.match(
            new RegExp(
              `(?:^|[\\s:])${req.varName}(?:_[0-9a-zA-Z]+)?\\s*=\\s*(.+)$`
            )
          );
          if (m) {
            const v = tryEvalSimpleNumeric(normalizeMathCore(m[1]));
            return v !== null && Math.abs(v - req.numVal!) <= tol;
          }
          const pureNum = tryEvalSimpleNumeric(normalizeMathCore(segLower));
          return pureNum !== null && Math.abs(pureNum - req.numVal!) <= tol;
        });
        if (!matched) return false;
      } else if (req.kind === 'number' && req.numVal !== undefined) {
        const tol = getNumericTolerance(req.numStr ?? '', req.numVal);
  
        if (req.keywordStem) {
          const keywordSegments = studentSegments.filter((seg) =>
            seg.toLowerCase().includes(req.keywordStem!)
          );
          if (keywordSegments.length > 0) {
            const keywordMatched = keywordSegments.some((seg) => {
              const nums = Array.from(
                seg.matchAll(
                  /(?<![a-zA-Z0-9_.])([+-]?\d+(?:\.\d+)?)(?![a-zA-Z0-9_.])/g
                )
              ).map((m) => Number(m[1]));
              return nums.some(
                (n) => Number.isFinite(n) && Math.abs(n - req.numVal!) <= tol
              );
            });
            if (!keywordMatched) return false;
            continue;
          }
        }
  
        const anyNumberMatched = studentSegments.some((seg) => {
          const nums = Array.from(
            seg.matchAll(
              /(?<![a-zA-Z0-9_.])([+-]?\d+(?:\.\d+)?)(?![a-zA-Z0-9_.])/g
            )
          ).map((m) => Number(m[1]));
          return nums.some(
            (n) => Number.isFinite(n) && Math.abs(n - req.numVal!) <= tol
          );
        });
        if (!anyNumberMatched) return false;
      }
    }
  
    return true;
  }
  
  export function checkStudentAnswer(
    studentInput: string,
    shortAnswer?: string,
    depth = 0
  ): boolean {
    if (!shortAnswer || !shortAnswer.trim()) return false;
    const studentTrimmed = studentInput.trim();
    if (!studentTrimmed) return false;
  
    const cleanedShortAnswer = shortAnswer
      .replace(
        /(?:^|\r?\n|\s+)(?:\*\*|__)?(?:Ledtråd|Hint|Bedömningsanvisning|Kommentar)(?:\*\*|__)?\s*:[\s\S]*$/i,
        ''
      )
      .trim();
    if (!cleanedShortAnswer) return false;
  
    const expandedShortAnswer = unwrapAlternativeParens(
      cleanedShortAnswer.replace(/\\(?:text|mathrm|mbox)\{([^}]*)\}/g, ' $1 ')
    );
  
    const facitAlternatives = expandedShortAnswer.split(/\s+\beller\b\s+/i);
    for (const alt of facitAlternatives) {
      const facitAssignments = parseNamedAssignments(alt);
      if (facitAssignments) {
        const studentAssignments = parseNamedAssignments(studentTrimmed);
        if (
          studentAssignments &&
          studentAssignments.length === facitAssignments.length &&
          facitAssignments.every((fItem) => {
            const sItem = studentAssignments.find(
              (s) => s.varName === fItem.varName
            );
            return (
              sItem !== undefined &&
              areSingleMathItemsEquivalent(sItem.value, fItem.value)
            );
          })
        ) {
          return true;
        }
      }
    }
  
    if (depth < 2) {
      const normStudentApprox = normalizeArrowsAndSymbols(studentTrimmed);
      if (normStudentApprox.includes(' ≈ ')) {
        const studentApproxParts = normStudentApprox
          .split(/\s*≈\s*/)
          .map((p) => p.trim())
          .filter(Boolean);
        if (
          studentApproxParts.length >= 2 &&
          studentApproxParts.every((part) =>
            checkStudentAnswer(part, expandedShortAnswer, depth + 1)
          )
        ) {
          return true;
        }
      }
    }
  
    if (depth === 0) {
      const preSplitParts = extractLabeledSubParts(expandedShortAnswer);
      if (
        preSplitParts &&
        new Set(preSplitParts.map((p) => p.label)).size === preSplitParts.length
      ) {
        const studentLabeledParts = extractLabeledSubParts(studentTrimmed);
        if (
          studentLabeledParts &&
          studentLabeledParts.length === preSplitParts.length &&
          studentLabeledParts.every(
            (sp, idx) =>
              sp.label === preSplitParts[idx].label &&
              checkStudentAnswer(sp.value, preSplitParts[idx].value, 1)
          )
        ) {
          return true;
        }
  
        if (!studentLabeledParts) {
          const studentRawItems = splitTopLevelItems(
            normalizeArrowsAndSymbols(studentTrimmed).replace(
              /(\d),(\d)/g,
              '$1.$2'
            )
          );
          if (
            studentRawItems.length === preSplitParts.length &&
            studentRawItems.every((item, idx) =>
              checkStudentAnswer(item, preSplitParts[idx].value, 1)
            )
          ) {
            return true;
          }
        }
      }
    }
  
    const isPrimitiveFunctionContext =
      /\b[FGH]\s*\(/.test(expandedShortAnswer) ||
      /\b[FGH]\s*\(/.test(studentTrimmed);
  
    const baseCandidates = expandedShortAnswer
      .split(/\s+(?:eller|alt\.?)\s+/i)
      .map((c) => c.trim())
      .filter(Boolean);
  
    const candidates: string[] = [];
    for (const rawCandidate of baseCandidates) {
      candidates.push(rawCandidate);
      const normCand = normalizeArrowsAndSymbols(rawCandidate);
  
      const withoutDvs = normCand.replace(/,\s*d\.?v\.?s\.?\s+.*$/i, '').trim();
      if (withoutDvs && withoutDvs !== normCand) {
        candidates.push(withoutDvs);
      }
      const withoutTrailingParenNote = (withoutDvs || normCand)
        .replace(/^(.+?)\s+\([^()]+\)\s*$/, '$1')
        .trim();
      if (
        withoutTrailingParenNote &&
        withoutTrailingParenNote !== (withoutDvs || normCand)
      ) {
        candidates.push(withoutTrailingParenNote);
      }
  
      const activeCand = withoutTrailingParenNote || withoutDvs || normCand;
      const topLevelItems = splitTopLevelItems(
        activeCand.replace(/(\d),(\d)/g, '$1.$2')
      );
      const hasMultiItemSep = topLevelItems.length > 1;
  
      if (topLevelItems.length === 2) {
        const firstEqIdx = topLevelItems[0].indexOf('=');
        const lhs1 =
          firstEqIdx !== -1 ? topLevelItems[0].slice(0, firstEqIdx).trim() : '';
        const secondAssignMatch = topLevelItems[1].match(
          /^([a-zA-ZåäöÅÄÖ](?:_[0-9a-zA-Z]+)?)\s*[=≈]\s*(.+)$/
        );
        if (
          lhs1 &&
          !/^[a-zA-ZåäöÅÄÖ](?:_[0-9a-zA-Z]+)?$/.test(lhs1) &&
          secondAssignMatch
        ) {
          candidates.push(topLevelItems[1]);
          for (const approxPart of topLevelItems[1].split(/\s*≈\s*/)) {
            const trimmedPart = approxPart.trim();
            if (trimmedPart && stripAnswerLabel(trimmedPart)) {
              candidates.push(trimmedPart);
            }
          }
        }
      }
  
      if (!hasMultiItemSep) {
        if (activeCand.includes(' ≈ ')) {
          for (const approxPart of activeCand.split(/\s*≈\s*/)) {
            const trimmedPart = approxPart.trim();
            if (trimmedPart && stripAnswerLabel(trimmedPart)) {
              candidates.push(trimmedPart);
            }
          }
        }
  
        const eqParts = activeCand
          .split(/\s*=\s*/)
          .map((p) => p.trim())
          .filter(Boolean);
        if (eqParts.length >= 3) {
          for (let i = 1; i < eqParts.length; i++) {
            if (eqParts[i]) candidates.push(eqParts[i]);
          }
        }
      }
    }
  
    for (const candidate of candidates) {
      if (depth === 0) {
        const facitLabeledParts = extractLabeledSubParts(candidate);
        if (facitLabeledParts) {
          const studentLabeledParts = extractLabeledSubParts(studentTrimmed);
          if (
            studentLabeledParts &&
            studentLabeledParts.length === facitLabeledParts.length &&
            studentLabeledParts.every(
              (sp, idx) =>
                sp.label === facitLabeledParts[idx].label &&
                checkStudentAnswer(sp.value, facitLabeledParts[idx].value, 1)
            )
          ) {
            return true;
          }
  
          if (!studentLabeledParts) {
            const studentRawItems = splitTopLevelItems(
              normalizeArrowsAndSymbols(studentTrimmed).replace(
                /(\d),(\d)/g,
                '$1.$2'
              )
            );
            if (
              studentRawItems.length === facitLabeledParts.length &&
              studentRawItems.every((item, idx) =>
                checkStudentAnswer(item, facitLabeledParts[idx].value, 1)
              )
            ) {
              return true;
            }
          }
        }
      }
  
      const studentMulti = normalizeMultiPartAnswer(studentTrimmed);
      const facitMulti = normalizeMultiPartAnswer(candidate);
      if (studentMulti === facitMulti) return true;
  
      const facitParts = extractSubItemValues(facitMulti);
      if (facitParts) {
        const studentParts =
          extractSubItemValues(studentMulti) ??
          studentMulti
            .replace(/[·•,;|/]/g, ' ')
            .split(/\s+/)
            .filter(Boolean);
        if (
          studentParts.length === facitParts.length &&
          studentParts.every((part, i) => part === facitParts[i])
        ) {
          return true;
        }
      }
  
      const studentCore = normalizeMathCore(studentTrimmed);
      const facitCore = normalizeMathCore(candidate);
      if (studentCore === facitCore) return true;
  
      if (
        isPrimitiveFunctionContext &&
        studentCore.replace(/\+c$/, '') === facitCore.replace(/\+c$/, '')
      ) {
        return true;
      }
  
      let studentWU = splitValueAndUnit(studentCore);
      let facitWU = splitValueAndUnit(facitCore);
  
      if (
        (facitWU.unit === '°c' || facitWU.unit === '°f') &&
        !studentWU.unit &&
        studentWU.value.endsWith(facitWU.unit[1]) &&
        studentWU.value.length > 1 &&
        /[0-9)]/.test(studentWU.value[studentWU.value.length - 2])
      ) {
        studentWU = {
          value: studentWU.value.slice(0, -1).trim(),
          unit: facitWU.unit,
        };
      } else if (
        (studentWU.unit === '°c' || studentWU.unit === '°f') &&
        !facitWU.unit &&
        facitWU.value.endsWith(studentWU.unit[1]) &&
        facitWU.value.length > 1 &&
        /[0-9)]/.test(facitWU.value[facitWU.value.length - 2])
      ) {
        facitWU = {
          value: facitWU.value.slice(0, -1).trim(),
          unit: studentWU.unit,
        };
      }
  
      const unitsCompatible = areUnitsCompatible(studentWU.unit, facitWU.unit);
  
      if (unitsCompatible) {
        const studentVal = stripOuterParens(studentWU.value);
        const facitVal = stripOuterParens(facitWU.value);
        if (studentVal === facitVal) return true;
  
        const studentValNum = tryEvalSimpleNumeric(studentVal);
        const facitValNum = tryEvalSimpleNumeric(facitVal);
        if (studentValNum !== null && facitValNum !== null) {
          const diff = Math.abs(studentValNum - facitValNum);
          const tol = getNumericTolerance(facitVal, facitValNum);
          if (diff <= tol) return true;
        }
  
        if (areAlgebraicallyEquivalent(studentVal, facitVal)) {
          return true;
        }
      }
  
      if (areAlgebraicallyEquivalent(studentCore, facitCore)) {
        return true;
      }
  
      if (checkReasoningWithFormula(studentCore, facitCore)) {
        return true;
      }
  
      const facitAssignments = parseNamedAssignments(candidate);
      if (facitAssignments) {
        const studentAssignments = parseNamedAssignments(studentTrimmed);
        if (
          studentAssignments &&
          studentAssignments.length === facitAssignments.length &&
          facitAssignments.every((fItem) => {
            const sItem = studentAssignments.find(
              (s) => s.varName === fItem.varName
            );
            return (
              sItem !== undefined &&
              areSingleMathItemsEquivalent(sItem.value, fItem.value)
            );
          })
        ) {
          return true;
        }
        continue;
      }
  
      const studentSet = splitRootSet(studentTrimmed);
      const facitSet = splitRootSet(candidate);
      if (facitSet.length > 1 && studentSet.length === facitSet.length) {
        const used = new Array(facitSet.length).fill(false);
        const allRootsMatched = studentSet.every((sItem) => {
          const matchIdx = facitSet.findIndex(
            (fItem, idx) =>
              !used[idx] && areSingleMathItemsEquivalent(sItem, fItem)
          );
          if (matchIdx === -1) return false;
          used[matchIdx] = true;
          return true;
        });
        if (allRootsMatched) {
          return true;
        }
      }
  
      const studentNum = tryEvalSimpleNumeric(studentCore);
      const facitNum = tryEvalSimpleNumeric(facitCore);
      if (studentNum !== null && facitNum !== null) {
        const diff = Math.abs(studentNum - facitNum);
        const tol = getNumericTolerance(facitCore, facitNum);
        if (diff <= tol) return true;
      }
  
      if (
        depth === 0 &&
        (checkMultiFactProseAnswer(studentTrimmed, candidate) ||
          checkProseMeasurementGroups(studentTrimmed, candidate))
      ) {
        return true;
      }
    }
  
    return false;
  }
  // ============================================================================
  // KRYSSRUTEUPPGIFTER: TOLKNING, RENDERING & RÄTTNING
  // ============================================================================
  
  export interface CheckboxOption {
    id: string;
    label: string;
    value: string;
  }
  
  export interface ParsedCheckboxPrompt {
    promptBefore: string;
    options: CheckboxOption[];
    columns: 1 | 2;
    promptAfter: string;
  }
  
  function splitRowCellsOutsideBraces(row: string): string[] {
    const cells: string[] = [];
    let depth = 0;
    let current = '';
  
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === '{') depth++;
      else if (ch === '}') depth = Math.max(0, depth - 1);
  
      if (ch === '&' && depth === 0) {
        cells.push(current.trim());
        current = '';
        continue;
      }
      current += ch;
    }
  
    if (current.trim() || cells.length > 0) {
      cells.push(current.trim());
    }
    return cells;
  }
  
  function stripLeadingCheckboxLatex(cell: string): string | null {
    const trimmed = cell.trim();
    const markerMatch = trimmed.match(
      /^(?:\\text\{\s*(?:\\square|\\Box|☐|□)\s*\}|\\square\b|\\Box\b|[☐□◻⬜])\s*/
    );
    if (!markerMatch) return null;
  
    let rest = trimmed.slice(markerMatch[0].length);
    rest = rest.replace(/^(?:\\[,;:! ]|\\quad\b|\\qquad\b|~|\s)+/, '').trim();
    if (!rest) return null;
  
    // Skydda geometrisymboler som \square ABCD
    if (/^[A-Z]{3,5}(?:[^a-zA-Z0-9=+\-*/^]|$)/.test(rest)) {
      return null;
    }
  
    return rest;
  }
  
  function formatArrayCellAsMathLabel(rawInner: string): string {
    const trimmed = rawInner.trim();
    if (trimmed.startsWith('$') && trimmed.endsWith('$')) {
      return trimmed;
    }
    // Om hela cellen är ren text i \text{...}, rendera som vanlig text
    const pureTextMatch = trimmed.match(/^\\text\{([^{}]+)\}$/);
    if (pureTextMatch) {
      return pureTextMatch[1].trim();
    }
    return `$${trimmed}$`;
  }
  
  function parseLineCheckboxSegment(
    rawLine: string
  ): Array<{ label: string; value: string }> | null {
    const trimmed = rawLine.trim();
    if (!trimmed) return null;
  
    // Dela upp om två kryssrutor ligger på samma rad separerade med >= 3 mellanslag eller tabb
    const chunks = trimmed
      .split(/\t+|\s{3,}(?=(?:[-*]\s*)?(?:\[\s*[xX ]?\s*\]|\$?\s*(?:\\square|\\Box)\b|[☐□◻⬜]))/)
      .map((c) => c.trim())
      .filter(Boolean);
  
    const parsedChunks: Array<{ label: string; value: string }> = [];
  
    for (const chunk of chunks) {
      // 1. Markdown-kryssruta: - [ ] Alt, * [ ] Alt, [ ] Alt
      const mdMatch = chunk.match(/^(?:[-*•]\s*)?\[\s*[xX ]?\s*\]\s+(.+)$/);
      if (mdMatch && mdMatch[1].trim()) {
        const content = mdMatch[1].trim();
        parsedChunks.push({ label: content, value: content });
        continue;
      }
  
      // 2. Unicode-kryssruta: ☐ Alt, □ Alt
      const uniMatch = chunk.match(/^[☐□◻⬜]\s*(.+)$/);
      if (uniMatch && uniMatch[1].trim()) {
        const content = uniMatch[1].trim();
        if (/^[A-Z]{3,5}(?:[^a-zA-Z0-9=+\-*/^]|$)/.test(content)) {
          return null;
        }
        parsedChunks.push({ label: content, value: content });
        continue;
      }
  
      // 3. Hel rad omsluten av $\square ...$
      const fullDollarMatch = chunk.match(
        /^\$\s*(?:\\square|\\Box)\b\s*([\s\S]+?)\s*\$$/
      );
      if (fullDollarMatch && fullDollarMatch[1].trim()) {
        const inner = fullDollarMatch[1]
          .replace(/^(?:\\[,;:! ]|\\quad\b|\\qquad\b|~|\s)+/, '')
          .trim();
        if (!inner || /^[A-Z]{3,5}(?:[^a-zA-Z0-9=+\-*/^]|$)/.test(inner)) {
          return null;
        }
        const formatted = formatArrayCellAsMathLabel(inner);
        parsedChunks.push({ label: formatted, value: formatted });
        continue;
      }
  
      // 4. $\square$ Alt eller \square Alt
      const texPrefixMatch = chunk.match(
        /^(?:\$\s*(?:\\square|\\Box)\s*\$|(?:\\square|\\Box)\b)\s*(.+)$/
      );
      if (texPrefixMatch && texPrefixMatch[1].trim()) {
        const content = texPrefixMatch[1]
          .replace(/^(?:\\[,;:! ]|\\quad\b|\\qquad\b|~|\s)+/, '')
          .trim();
        if (!content || /^[A-Z]{3,5}(?:[^a-zA-Z0-9=+\-*/^]|$)/.test(content)) {
          return null;
        }
        const label =
          content.includes('$') || !/[\\^_{}]/.test(content)
            ? content
            : `$${content}$`;
        parsedChunks.push({ label, value: label });
        continue;
      }
  
      return null;
    }
  
    return parsedChunks.length > 0 ? parsedChunks : null;
  }
  
  export function parseCheckboxPrompt(
    prompt: string
  ): ParsedCheckboxPrompt | null {
    if (!prompt || !prompt.trim()) return null;
  
    // 1. LaTeX-uppställning: $$\begin{array}{ll} \square ... & \square ... \end{array}$$
    const arrayRegex =
      /(?:\$\$|\\\[)\s*\\begin\{(array|tabular)\}\{([^}]*)\}([\s\S]*?)\\end\{\1\}\s*(?:\$\$|\\\])/;
    const arrayMatch = arrayRegex.exec(prompt);
  
    if (arrayMatch) {
      const colSpec = arrayMatch[2] ?? '';
      const body = arrayMatch[3] ?? '';
      const colCount = (colSpec.match(/[lcrpm]/gi) ?? []).length;
      const columns: 1 | 2 = colCount >= 2 ? 2 : 1;
  
      const rows = body.split(/\\\\(?:\s*\[[^\]]*\])?/);
      const options: CheckboxOption[] = [];
      let validCheckboxCells = 0;
  
      for (const rawRow of rows) {
        const cleanedRow = rawRow
          .replace(/\\hline/g, '')
          .replace(/\\cline\{[^}]*\}/g, '')
          .trim();
        if (!cleanedRow) continue;
  
        const cells = splitRowCellsOutsideBraces(cleanedRow);
        for (const cell of cells) {
          if (!cell) continue;
          const inner = stripLeadingCheckboxLatex(cell);
          if (inner) {
            validCheckboxCells++;
            const label = formatArrayCellAsMathLabel(inner);
            options.push({
              id: `cb-${options.length}`,
              label,
              value: label,
            });
          }
        }
      }
  
      if (validCheckboxCells >= 2) {
        return {
          promptBefore: prompt.slice(0, arrayMatch.index).trim(),
          options,
          columns,
          promptAfter: prompt
            .slice(arrayMatch.index + arrayMatch[0].length)
            .trim(),
        };
      }
    }
  
    // 2. Radbaserade kryssrutor (☐, □, \square, - [ ])
    const lines = prompt.split(/\r?\n/);
    let inFence = false;
    let blockStart = -1;
    let blockEnd = -1;
    let collected: Array<{ label: string; value: string }> = [];
    let maxItemsPerLine = 1;
  
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^\s*```/.test(line)) {
        inFence = !inFence;
        if (collected.length >= 2) break;
        blockStart = -1;
        collected = [];
        continue;
      }
      if (inFence) continue;
  
      if (!line.trim()) {
        // Tillåt enstaka blankrad inne i en pågående krysslista om nästa rad också är en kryssruta
        if (
          blockStart !== -1 &&
          i + 1 < lines.length &&
          parseLineCheckboxSegment(lines[i + 1]) !== null
        ) {
          continue;
        }
        if (collected.length >= 2) break;
        blockStart = -1;
        collected = [];
        continue;
      }
  
      const parsedLine = parseLineCheckboxSegment(line);
      if (parsedLine) {
        if (blockStart === -1) blockStart = i;
        blockEnd = i;
        maxItemsPerLine = Math.max(maxItemsPerLine, parsedLine.length);
        collected.push(...parsedLine);
      } else {
        if (collected.length >= 2) break;
        blockStart = -1;
        collected = [];
        maxItemsPerLine = 1;
      }
    }
  
    if (collected.length >= 2 && blockStart !== -1 && blockEnd !== -1) {
      return {
        promptBefore: lines.slice(0, blockStart).join('\n').trim(),
        options: collected.map((item, idx) => ({
          id: `cb-${idx}`,
          label: item.label,
          value: item.value,
        })),
        columns: maxItemsPerLine >= 2 ? 2 : 1,
        promptAfter: lines.slice(blockEnd + 1).join('\n').trim(),
      };
    }
  
    return null;
  }
  
  function normalizeCheckboxTextFallback(raw: string): string {
    return normalizeArrowsAndSymbols(raw)
      .toLowerCase()
      .replace(/(\d),(\d)/g, '$1.$2')
      .replace(/^(?:\\square|\\Box|[☐□◻⬜])\s*/i, '')
      .replace(/\s+/g, ' ')
      .replace(/[.!;:,]+$/g, '')
      .trim();
  }
  
  function matchSingleCheckboxOption(
    expectedRaw: string,
    options: CheckboxOption[]
  ): number {
    const cleanedExpected = expectedRaw
      .replace(/^(?:\\square|\\Box|[☐□◻⬜])\s*/i, '')
      .trim();
    if (!cleanedExpected) return -1;
  
    const expectedCore = normalizeMathCore(cleanedExpected);
    const expectedText = normalizeCheckboxTextFallback(cleanedExpected);
  
    // 1. Matcha mot alternativets innehåll (matematiskt eller textmässigt)
    for (let i = 0; i < options.length; i++) {
      const optCore = normalizeMathCore(options[i].value);
      const optText = normalizeCheckboxTextFallback(options[i].value);
  
      if (
        optText === expectedText ||
        areSingleMathItemsEquivalent(optCore, expectedCore)
      ) {
        return i;
      }
    }
  
    // 2. Stöd om kortfacit anger ordningsnummer/bokstav (t.ex. "Alternativ 2", "2", "B")
    const indexLabelMatch = cleanedExpected.match(
      /^(?:alternativ\s*)?([1-9]|[a-h])\.?$/i
    );
    if (indexLabelMatch) {
      const token = indexLabelMatch[1].toLowerCase();
      const idx = /^[1-9]$/.test(token)
        ? Number(token) - 1
        : token.charCodeAt(0) - 'a'.charCodeAt(0);
      if (idx >= 0 && idx < options.length) {
        return idx;
      }
    }
  
    return -1;
  }
  
  export function checkCheckboxAnswer(
    selectedValues: string[],
    options: CheckboxOption[],
    shortAnswer?: string
  ): boolean {
    if (!shortAnswer || !shortAnswer.trim() || selectedValues.length === 0) {
      return false;
    }
  
    const selectedIndices = Array.from(
      new Set(
        selectedValues
          .map((val) => options.findIndex((o) => o.value === val))
          .filter((idx) => idx !== -1)
      )
    );
    if (selectedIndices.length === 0) return false;
  
    let cleanedFacit = shortAnswer
      .trim()
      .replace(/^(?:svar|kortfacit)\s*:\s*/i, '')
      .trim();
  
    // Ta bort avslutande förklarande parentes om delen före parentesen är själva svaret
    const trailingNoteMatch = cleanedFacit.match(/^(.+?)\s+\(([^()]{8,})\)\s*$/);
    if (
      trailingNoteMatch &&
      !/^[0-9.,+\-*/^xXyY\s]+$/.test(trailingNoteMatch[2])
    ) {
      cleanedFacit = trailingNoteMatch[1].trim();
    }
  
    // Kontrollera först om hela kortfacit matchar ett enskilt alternativ
    // (viktigt för t.ex. "Båda (1) och (2)" som innehåller ordet "och")
    const wholeMatchIdx = matchSingleCheckboxOption(cleanedFacit, options);
    if (wholeMatchIdx !== -1) {
      return selectedIndices.length === 1 && selectedIndices[0] === wholeMatchIdx;
    }
  
    // Dela upp kortfacit i delalternativ vid kommatecken, semikolon, "och", "samt", "&" eller radbrytning
    const expectedParts = cleanedFacit
      .split(/\r?\n|\s*&\s*/)
      .flatMap((chunk) => splitTopLevelItems(chunk))
      .map((p) => p.trim())
      .filter(Boolean);
  
    if (expectedParts.length > 0) {
      const expectedIndices = new Set<number>();
      let allMapped = true;
  
      for (const part of expectedParts) {
        const idx = matchSingleCheckboxOption(part, options);
        if (idx === -1) {
          allMapped = false;
          break;
        }
        expectedIndices.add(idx);
      }
  
      if (allMapped && expectedIndices.size > 0) {
        return (
          selectedIndices.length === expectedIndices.size &&
          selectedIndices.every((idx) => expectedIndices.has(idx))
        );
      }
    }
  
    // Reservkontroll via checkStudentAnswer
    return checkStudentAnswer(selectedValues.join(', '), cleanedFacit);
  }