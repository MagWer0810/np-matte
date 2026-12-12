import { normalizeExamPart, type MathTask } from '../types';

export interface AnswerCheckResult {
  isCorrect: boolean;
  normalizedExpected: string;
}

export interface AnswerFormatHint {
  type: 'EXACT' | 'ROUNDED' | 'MULTI';
  label: string;
  detail: string;
}

const TRAILING_UNITS = [
  'v\\.e\\.?',
  'a\\.e\\.?',
  'l\\.e\\.?',
  'timmar',
  'timme',
  'minuter',
  'minut',
  'sekunder',
  'sekund',
  'grader',
  'grad',
  'cm\\^?3',
  'cm\\^?2',
  'dm\\^?3',
  'dm\\^?2',
  'm\\^?3',
  'm\\^?2',
  'km/h',
  'm/s',
  'cm',
  'mm',
  'dm',
  'km',
  'm',
  'kr',
  'st',
  '°',
];

const UNIT_REGEX = new RegExp(
  `(?:\\s*(?:\\\\text\\{[^}]*\\}|\\\\mathrm\\{[^}]*\\}|${TRAILING_UNITS.join('|')}))+$`,
  'i'
);

/**
 * Avgör om en uppgift är en ren kortsvarsuppgift (Delprov A)
 * som lämpar sig för automatisk snabbrättning.
 */
export function isAutoCheckableTask(
  task: Pick<MathTask, 'part' | 'shortAnswer'>
): boolean {
  if (normalizeExamPart(task.part) !== 'Delprov A') return false;

  const raw = (task.shortAnswer ?? '').trim();
  if (!raw || raw.length > 85) return false;

  const plain = raw.replace(/\$+/g, '').trim();
  if (!plain) return false;

  // Hoppa över platshållare, deluppgifter (a/b) och rena förklarings-/bevisuppgifter
  if (/^se\s+lösningsförslag/i.test(plain)) return false;
  if (/\ba\)\s*[\s\S]*\bb\)/i.test(plain)) return false;
  if (
    /^(?:bevis|verifiera|visa|förklara|motivera|skiss|rit|en\s+)/i.test(plain)
  ) {
    return false;
  }
  if (plain.includes(';')) return false;
  if ((plain.match(/:/g) ?? []).length >= 1) return false;

  return true;
}

/**
 * Analyserar uppgiftstexten och kortfacit för att ge eleven en diskret
 * indikator på om svaret ska anges exakt, avrundat eller med flera lösningar.
 */
export function getAnswerFormatHint(
  task: Pick<MathTask, 'prompt' | 'shortAnswer'>
): AnswerFormatHint | null {
  const promptLower = (task.prompt ?? '').toLowerCase();
  const ansRaw = (task.shortAnswer ?? '').trim();
  const ansPlain = ansRaw
    .replace(/\$+/g, '')
    .replace(/(\d)\{,\}(\d)/g, '$1,$2')
    .trim();

  if (!ansPlain) return null;

  if (
    /avrunda|närmevärde|decimal(?:er)?|gällande\s+siffror|närmaste\s+(?:heltal|tiondel|hundradel|tusendel|procent|tiotal|hundratal)/i.test(
      promptLower
    )
  ) {
    return {
      type: 'ROUNDED',
      label: 'Avrundat svar',
      detail: 'Följ avrundningen som anges i uppgiften',
    };
  }

  if (
    /exakt/i.test(promptLower) ||
    /\\sqrt|√|\\pi|π|\\ln|\\lg|\be\^/.test(ansRaw)
  ) {
    return {
      type: 'EXACT',
      label: 'Exakt svar',
      detail: 'Svara med t.ex. bråk, √ eller π (inte avrundat decimaltal)',
    };
  }

  if (/\\d?frac/.test(ansRaw)) {
    return {
      type: 'EXACT',
      label: 'Exakt svar (t.ex. bråk)',
      detail: 'Svara i bråkform (t.ex. 3/4) eller exakt decimaltal',
    };
  }

  if (/\\pm|±|,|\boch\b/i.test(ansPlain)) {
    return {
      type: 'MULTI',
      label: 'Flera lösningar',
      detail: 'Separera lösningar med kommatecken eller använd ±',
    };
  }

  return null;
}

function isNoSolutionText(str: string): boolean {
  const norm = str
    .replace(/\$+/g, '')
    .toLowerCase()
    .replace(/[.!?]+$/g, '')
    .trim();
  return /^(?:saknar\s+(?:reella\s+)?lösning(?:ar)?|inga\s+(?:reella\s+)?lösningar|ingen\s+(?:reell\s+)?lösning|ej\s+definierat|odefinierat|lösningsmängden\s+är\s+tom)$/.test(
    norm
  );
}

/**
 * Tar bort balanserade yttre parenteser runt ett helt svar, t.ex. (c=2) -> c=2,
 * men behåller koordinatpar som innehåller kommatecken, t.ex. (2, 3).
 */
function unwrapOuterParens(str: string): string {
  let s = str.trim();
  while (s.length >= 2 && s.startsWith('(') && s.endsWith(')')) {
    const inner = s.slice(1, -1);
    if (inner.includes(',')) break;

    let depth = 0;
    let wrapsWholeString = true;
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '(') depth++;
      else if (s[i] === ')') {
        depth--;
        if (depth === 0 && i < s.length - 1) {
          wrapsWholeString = false;
          break;
        }
      }
    }
    if (!wrapsWholeString || depth !== 0) break;
    s = inner.trim();
  }
  return s;
}

function cleanMathString(raw: string): string {
  if (isNoSolutionText(raw)) {
    return 'NOSOLUTION';
  }

  let s = raw
    .replace(/\$\$/g, '')
    .replace(/\$/g, '')
    .replace(/\\left|\\right/g, '')
    .replace(/\\(?:text|mathrm)\{\s*(och|eller)\s*\}/gi, ' $1 ')
    .replace(/\\[,;!quad]+/g, ' ')
    .replace(/\\dfrac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, '(($1)/($2))')
    .replace(/\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, '(($1)/($2))')
    .replace(/\\sqrt\s*\{([^{}]+)\}/g, 'sqrt($1)')
    .replace(/√\s*\(([^()]+)\)/g, 'sqrt($1)')
    .replace(/√\s*(\d+(?:[.,]\d+)?|[a-zA-Z])/g, 'sqrt($1)')
    .replace(/\\pi\b|π/g, 'pi')
    .replace(/\\infty\b|∞|\boändligheten\b/gi, 'inf')
    .replace(/\\ln\b/g, 'ln')
    .replace(/\\lg\b/g, 'lg')
    .replace(/\\sin\b/g, 'sin')
    .replace(/\\cos\b/g, 'cos')
    .replace(/\\tan\b/g, 'tan')
    .replace(/\\cdot|\\times|[·×]/g, '*')
    .replace(/[−–]/g, '-')
    .replace(/\\pm|±/g, '+-')
    .replace(/\\le\b|≤/g, '<=')
    .replace(/\\ge\b|≥/g, '>=')
    .replace(/\\neq\b|≠/g, '!=')
    .replace(
      /\^\{\s*(?:\\circ|\\text\{o\}|\\mathrm\{o\}|°)\s*\}|\^\\circ|\\degree\b|°/g,
      ''
    )
    .trim();

  // Ta bort avslutande skiljetecken (t.ex. punkt efter facitsvar)
  s = s.replace(/[.!]+$/g, '').trim();

  // Byt svenskt decimalkomma mellan siffror mot punkt (t.ex. 0,5 eller 0{,}5 -> 0.5)
  s = s.replace(/(\d)\{,\}(\d)/g, '$1.$2');
  s = s.replace(/(\d),(\d)/g, '$1.$2');

  // Ta bort yttre parenteser runt hela svaret (t.ex. (c=2) -> c=2) och ev. punkt inuti
  s = unwrapOuterParens(s).replace(/[.!]+$/g, '').trim();

  // Ta bort avslutande enheter
  s = s.replace(UNIT_REGEX, '').trim();

  return s;
}

function stripOptionalAssignment(expr: string): string {
  // Om svaret är t.ex. "x = 4" eller "x_1 = 2", plocka ut högerledet "4" / "2"
  const match = expr.match(
    /^[a-zA-Z](?:_\{?\d+\}?|\d+)?(?:'\(x\)|\(x\))?\s*=\s*(.+)$/
  );
  return match ? match[1].trim() : expr;
}

type Token =
  | { type: 'num'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: string }
  | { type: 'lparen' }
  | { type: 'rparen' };

function tokenizeExpression(input: string): Token[] | null {
  const rawTokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (/\d/.test(ch) || (ch === '.' && /\d/.test(input[i + 1] ?? ''))) {
      let numStr = '';
      while (i < input.length && /[\d.]/.test(input[i])) {
        numStr += input[i++];
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) return null;
      rawTokens.push({ type: 'num', value: val });
      continue;
    }

    if (/[a-zA-Z]/.test(ch)) {
      let ident = '';
      while (i < input.length && /[a-zA-Z]/.test(input[i])) {
        ident += input[i++];
      }
      rawTokens.push({ type: 'ident', value: ident.toLowerCase() });
      continue;
    }

    if (ch === '(') {
      rawTokens.push({ type: 'lparen' });
      i++;
      continue;
    }

    if (ch === ')') {
      rawTokens.push({ type: 'rparen' });
      i++;
      continue;
    }

    if ('+-*/^'.includes(ch)) {
      rawTokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }

    return null;
  }

  // Lägg in implicit multiplikation (t.ex. 2pi -> 2*pi, 2(3+1) -> 2*(3+1))
  const withImplicitMul: Token[] = [];
  const isConstantIdent = (t: Token) =>
    t.type === 'ident' && (t.value === 'pi' || t.value === 'e');

  for (let idx = 0; idx < rawTokens.length; idx++) {
    const curr = rawTokens[idx];
    const prev = withImplicitMul[withImplicitMul.length - 1];

    if (prev) {
      const prevEndsValue =
        prev.type === 'num' ||
        prev.type === 'rparen' ||
        isConstantIdent(prev);
      const currStartsValue =
        curr.type === 'num' ||
        curr.type === 'lparen' ||
        curr.type === 'ident';

      if (prevEndsValue && currStartsValue) {
        withImplicitMul.push({ type: 'op', value: '*' });
      }
    }

    withImplicitMul.push(curr);
  }

  return withImplicitMul;
}

/**
 * Säker rekursiv uttrycksberäknare utan eval() för numeriska svar
 * (t.ex. 1/2, 0.5, 2*sqrt(2), pi/3, e^2).
 */
function evaluateNumericExpression(expr: string): number | null {
  const tokens = tokenizeExpression(expr);
  if (!tokens || tokens.length === 0) return null;

  let pos = 0;

  const parseExpr = (): number | null => {
    let left = parseTerm();
    if (left === null) return null;

    while (pos < tokens.length) {
      const tok = tokens[pos];
      if (tok.type === 'op' && (tok.value === '+' || tok.value === '-')) {
        pos++;
        const right = parseTerm();
        if (right === null) return null;
        left = tok.value === '+' ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  };

  const parseTerm = (): number | null => {
    let left = parsePower();
    if (left === null) return null;

    while (pos < tokens.length) {
      const tok = tokens[pos];
      if (tok.type === 'op' && (tok.value === '*' || tok.value === '/')) {
        pos++;
        const right = parsePower();
        if (right === null) return null;
        if (tok.value === '/') {
          if (Math.abs(right) < 1e-12) return null;
          left = left / right;
        } else {
          left = left * right;
        }
      } else {
        break;
      }
    }
    return left;
  };

  const parsePower = (): number | null => {
    const base = parseUnary();
    if (base === null) return null;

    if (pos < tokens.length) {
      const tok = tokens[pos];
      if (tok.type === 'op' && tok.value === '^') {
        pos++;
        const exp = parsePower();
        if (exp === null) return null;
        return Math.pow(base, exp);
      }
    }
    return base;
  };

  const parseUnary = (): number | null => {
    if (pos < tokens.length) {
      const tok = tokens[pos];
      if (tok.type === 'op' && (tok.value === '+' || tok.value === '-')) {
        pos++;
        const val = parseUnary();
        if (val === null) return null;
        return tok.value === '-' ? -val : val;
      }
    }
    return parsePrimary();
  };

  const parsePrimary = (): number | null => {
    if (pos >= tokens.length) return null;
    const tok = tokens[pos];

    if (tok.type === 'num') {
      pos++;
      return tok.value;
    }

    if (tok.type === 'lparen') {
      pos++;
      const inner = parseExpr();
      if (
        inner === null ||
        pos >= tokens.length ||
        tokens[pos].type !== 'rparen'
      ) {
        return null;
      }
      pos++;
      return inner;
    }

    if (tok.type === 'ident') {
      pos++;
      if (tok.value === 'pi') return Math.PI;
      if (tok.value === 'e') return Math.E;

      if (pos < tokens.length && tokens[pos].type === 'lparen') {
        pos++;
        const arg = parseExpr();
        if (
          arg === null ||
          pos >= tokens.length ||
          tokens[pos].type !== 'rparen'
        ) {
          return null;
        }
        pos++;

        if (tok.value === 'sqrt') return arg < 0 ? null : Math.sqrt(arg);
        if (tok.value === 'sin') return Math.sin(arg);
        if (tok.value === 'cos') return Math.cos(arg);
        if (tok.value === 'tan') return Math.tan(arg);
        if (tok.value === 'ln') return arg <= 0 ? null : Math.log(arg);
        if (tok.value === 'lg') return arg <= 0 ? null : Math.log10(arg);
        if (tok.value === 'abs') return Math.abs(arg);
      }
      return null;
    }

    return null;
  };

  const result = parseExpr();
  if (result === null || pos !== tokens.length || !Number.isFinite(result)) {
    return null;
  }
  return result;
}

function canonicalSymbolic(expr: string): string {
  return expr
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/\{|\}/g, '')
    .replace(/\*\*/g, '^');
}

function compareSingleItem(userItem: string, expectedItem: string): boolean {
  const uClean = cleanMathString(userItem);
  const eClean = cleanMathString(expectedItem);
  if (!uClean || !eClean) return false;

  if (uClean === 'NOSOLUTION' && eClean === 'NOSOLUTION') {
    return true;
  }

  const uValPart = stripOptionalAssignment(uClean);
  const eValPart = stripOptionalAssignment(eClean);

  // 1. Numerisk jämförelse (klarar bråk vs decimaltal, exakt rot/pi vs decimal osv.)
  const uNum = evaluateNumericExpression(uValPart);
  const eNum = evaluateNumericExpression(eValPart);

  if (uNum !== null && eNum !== null) {
    const hasRoundedDecimal = /\.\d{1,3}\b/.test(eValPart);
    const tol = hasRoundedDecimal
      ? 0.006
      : 1e-4 * Math.max(1, Math.abs(eNum));
    if (Math.abs(uNum - eNum) <= tol) {
      return true;
    }
  }

  // 2. Symbolisk/algebraisk jämförelse (t.ex. 2x + 3, 3 + 4i, inf, -inf)
  if (canonicalSymbolic(uClean) === canonicalSymbolic(eClean)) {
    return true;
  }
  if (canonicalSymbolic(uValPart) === canonicalSymbolic(eValPart)) {
    return true;
  }

  return false;
}

function expandPlusMinusParts(parts: string[]): string[] {
  const expanded: string[] = [];
  for (const part of parts) {
    const valPart = stripOptionalAssignment(part);
    const pmMatch = valPart.match(/^\+-\s*(.+)$/);
    if (pmMatch) {
      const mag = pmMatch[1].trim();
      expanded.push(mag, `-${mag}`);
    } else {
      expanded.push(part);
    }
  }
  return expanded;
}

/**
 * Delar upp deluppgifter på formen "a) ... b) ..." (både på samma rad och med radbrytningar).
 */
function parseLabeledSubTasks(
  raw: string
): Array<{ label: string; answer: string }> | null {
  const withoutDollar = raw.replace(/\$+/g, '').trim();
  const labelRegex = /(?:^|[\s,;.])([a-h])\)\s*/gi;
  const matches: Array<{ label: string; start: number; contentStart: number }> =
    [];

  let m: RegExpExecArray | null;
  while ((m = labelRegex.exec(withoutDollar)) !== null) {
    matches.push({
      label: m[1].toLowerCase(),
      start: m.index,
      contentStart: m.index + m[0].length,
    });
  }

  if (matches.length < 2 || matches[0].label !== 'a') {
    return null;
  }

  const subTasks: Array<{ label: string; answer: string }> = [];
  for (let i = 0; i < matches.length; i++) {
    const end =
      i + 1 < matches.length ? matches[i + 1].start : withoutDollar.length;
    const answer = withoutDollar.slice(matches[i].contentStart, end).trim();
    if (!answer) return null;
    subTasks.push({ label: matches[i].label, answer });
  }

  const uniqueLabels = new Set(subTasks.map((s) => s.label));
  if (uniqueLabels.size !== subTasks.length) return null;

  return subTasks;
}

function parseNamedAssignments(
  raw: string
): Array<{ varName: string; value: string }> | null {
  const cleaned = cleanMathString(raw);
  const rawParts = cleaned
    .split(/\s*(?:,\s*(?![^()]*\))|;|\r?\n|&|\boch\b|\bsamt\b)\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);

  if (rawParts.length < 2) return null;

  const assignments: Array<{ varName: string; value: string }> = [];
  for (const part of rawParts) {
    const m = part.match(
      /^([a-zA-ZåäöÅÄÖ](?:_\{?\d+\}?|\d+)?)\s*=\s*(.+)$/
    );
    if (!m) return null;
    const varName = m[1].toLowerCase().replace(/[{}]/g, '');
    const value = m[2].trim();
    if (!value) return null;
    assignments.push({ varName, value });
  }

  const uniqueVars = new Set(assignments.map((a) => a.varName));
  if (uniqueVars.size !== assignments.length) return null;

  return assignments;
}

export function checkShortAnswer(
  userInput: string,
  expectedShortAnswer: string
): AnswerCheckResult {
  const trimmedInput = userInput.trim();
  const cleanExpectedDisplay = expectedShortAnswer.replace(/\$+/g, '').trim();

  if (!trimmedInput) {
    return { isCorrect: false, normalizedExpected: cleanExpectedDisplay };
  }

  // Stöd för deluppgifter (t.ex. "a) (c=2). b) (x=1,5).")
  const expectedSubTasks = parseLabeledSubTasks(expectedShortAnswer);
  if (expectedSubTasks) {
    const userSubTasks = parseLabeledSubTasks(trimmedInput);
    if (userSubTasks) {
      const isCorrect =
        userSubTasks.length === expectedSubTasks.length &&
        expectedSubTasks.every((eSub) => {
          const uSub = userSubTasks.find((u) => u.label === eSub.label);
          return (
            uSub !== undefined &&
            checkShortAnswer(uSub.answer, eSub.answer).isCorrect
          );
        });
      return { isCorrect, normalizedExpected: cleanExpectedDisplay };
    }

    // Om eleven skrivit delsvaren utan "a)" och "b)", t.ex. "c=2, x=1,5"
    const normalizedInput = trimmedInput
      .replace(/(\d)\{,\}(\d)/g, '$1.$2')
      .replace(/(\d),(\d)/g, '$1.$2');
    const plainUserParts = normalizedInput
      .split(/\s*(?:,\s*(?![^()]*\))|;|\r?\n)\s*/i)
      .map((s) => s.trim())
      .filter(Boolean);

    if (plainUserParts.length === expectedSubTasks.length) {
      const isCorrect = expectedSubTasks.every(
        (eSub, idx) =>
          checkShortAnswer(plainUserParts[idx], eSub.answer).isCorrect
      );
      return { isCorrect, normalizedExpected: cleanExpectedDisplay };
    }

    return { isCorrect: false, normalizedExpected: cleanExpectedDisplay };
  }

  const expectedAssignments = parseNamedAssignments(expectedShortAnswer);
  if (expectedAssignments) {
    const userAssignments = parseNamedAssignments(trimmedInput);
    const isCorrect =
      userAssignments !== null &&
      userAssignments.length === expectedAssignments.length &&
      expectedAssignments.every((eItem) => {
        const uItem = userAssignments.find((u) => u.varName === eItem.varName);
        return (
          uItem !== undefined && compareSingleItem(uItem.value, eItem.value)
        );
      });
    return { isCorrect, normalizedExpected: cleanExpectedDisplay };
  }

  // Stöd för flera rötter separerade med kommatecken, semikolon, "och", "samt", "eller" eller ±
  const splitParts = (str: string) =>
    expandPlusMinusParts(
      str
        .split(
          /\s*(?:,\s*(?![^()]*\))|;|\r?\n|&|\boch\b|\bsamt\b|\beller\b)\s*/i
        )
        .map((s) => s.trim())
        .filter(Boolean)
    );

  const expectedParts = splitParts(cleanMathString(expectedShortAnswer));
  const userParts = splitParts(cleanMathString(trimmedInput));

  if (
    expectedParts.length > 1 &&
    userParts.length === expectedParts.length
  ) {
    const used = new Array(expectedParts.length).fill(false);
    const allMatched = userParts.every((uPart) => {
      const matchIdx = expectedParts.findIndex(
        (ePart, idx) => !used[idx] && compareSingleItem(uPart, ePart)
      );
      if (matchIdx === -1) return false;
      used[matchIdx] = true;
      return true;
    });

    if (allMatched) {
      return { isCorrect: true, normalizedExpected: cleanExpectedDisplay };
    }
  }

  const singleMatch = compareSingleItem(trimmedInput, expectedShortAnswer);
  return {
    isCorrect: singleMatch,
    normalizedExpected: cleanExpectedDisplay,
  };
}