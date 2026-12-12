import type { MathTask } from '../types';
import { getTaskSubtopic } from './subtopicClassifier';

export interface TaskHintResult {
  step1: string;
  step2?: string;
  customHint?: string;
  firstStep?: string;
  formulaTip: string;
}

function hasBalancedMath(text: string): boolean {
  const displayMatches = text.match(/\$\$/g);
  if (displayMatches && displayMatches.length % 2 !== 0) return false;

  const withoutDisplay = text.replace(/\$\$[\s\S]*?\$\$/g, '');
  const inlineMatches = withoutDisplay.match(/\$/g);
  if (inlineMatches && inlineMatches.length % 2 !== 0) return false;

  return true;
}

function normalizeForComparison(text: string): string {
  return text
    .replace(/\$+/g, '')
    .replace(/\\[a-zA-Z]+/g, '')
    .replace(/[{}\s.,;:!?()[\]]/g, '')
    .toLowerCase();
}

function extractFirstSentenceOutsideMath(text: string): string {
  let inDisplayMath = false;
  let inInlineMath = false;
  let braceDepth = 0;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (ch === '\\') {
      i++;
      continue;
    }

    if (ch === '$' && next === '$' && !inInlineMath) {
      inDisplayMath = !inDisplayMath;
      i++;
      continue;
    }

    if (ch === '$' && !inDisplayMath) {
      inInlineMath = !inInlineMath;
      continue;
    }

    if (!inDisplayMath && !inInlineMath) {
      if (ch === '{') braceDepth++;
      else if (ch === '}' && braceDepth > 0) braceDepth--;

      if (
        braceDepth === 0 &&
        (ch === '.' || ch === '!' || ch === '?') &&
        (!next || /\s/.test(next))
      ) {
        return text.slice(0, i + 1).trim();
      }
    }
  }

  return text.trim();
}

function extractSafeFirstStep(
  solution: string,
  shortAnswer: string
): string | undefined {
  if (!solution || !solution.trim()) return undefined;

  // Ta bort eventuell avslutande "Svar: ..."-rad
  const withoutFinalAnswer = solution
    .replace(/\n?\s*(?:Svar|Kortfacit)\s*:[\s\S]*$/i, '')
    .trim();

  if (!withoutFinalAnswer) return undefined;

  // Dela upp i stycken men håll ihop $$...$$-block
  const blocks: string[] = [];
  let current: string[] = [];
  let insideDisplayBlock = false;

  for (const line of withoutFinalAnswer.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed && !insideDisplayBlock) {
      if (current.length > 0) {
        blocks.push(current.join('\n'));
        current = [];
      }
      continue;
    }

    const displayCount = (trimmed.match(/\$\$/g) || []).length;
    if (displayCount % 2 === 1) {
      insideDisplayBlock = !insideDisplayBlock;
    }
    current.push(trimmed);
  }

  if (current.length > 0) {
    blocks.push(current.join('\n'));
  }

  // Hoppa över rena rubrikrader som "Lösning:" eller "Steg 1:"
  let candidate = blocks[0] ?? '';
  if (/^(?:Lösning|Steg\s*1|Ansats)\s*:?\s*$/i.test(candidate) && blocks[1]) {
    candidate = blocks[1];
  }

  // Om första blocket är ren text/inline-matematik, ta första meningen
  if (!candidate.includes('$$')) {
    candidate = extractFirstSentenceOutsideMath(candidate);
  }

  // Om första raden är en kedja med implikationspilar (=>), visa bara första ledet
  const arrowMatch = candidate.match(
    /^(.*?)(\s*(?:\\Rightarrow|\\implies|=>)\s*)/
  );
  if (arrowMatch) {
    let leftSide = arrowMatch[1].trim();
    const dollarCount = (leftSide.match(/\$/g) || []).length;
    if (dollarCount % 2 === 1) {
      leftSide = `${leftSide}$`;
    }
    candidate = leftSide;
  }

  if (candidate.length < 12 || !hasBalancedMath(candidate)) {
    return undefined;
  }

  const normCandidate = normalizeForComparison(candidate);
  const normAnswer = normalizeForComparison(shortAnswer);

  if (!normCandidate) return undefined;
  if (
    normAnswer.length >= 2 &&
    (normCandidate === normAnswer || normCandidate.endsWith(normAnswer))
  ) {
    return undefined;
  }

  return candidate;
}

function getTopicFormulaTip(
  topic: string,
  prompt: string,
  subtopic?: string
): string {
  const combined = `${topic} ${subtopic ?? ''} ${prompt}`.toLowerCase();

  if (/differentialekvation|y''|y'\s*[+-]/.test(combined)) {
    if (/y''/.test(combined)) {
      return 'Ställ upp den karakteristiska ekvationen $r^2 + ar + b = 0$ och avgör utifrån rötterna $r_1, r_2$ vilken allmän lösning $y$ som gäller i formelbladet.';
    }
    return 'Skriv differentialekvationen på standardformen $y\' + ay = b$ och använd lösningsformeln $y = Ce^{-ax} + \\frac{b}{a}$ ur formelbladet. Bestäm sedan konstanten $C$ med begynnelsevillkoret.';
  }

  if (/rotationsvolym/.test(combined)) {
    return 'Använd skivmetoden $V = \\pi \\int_a^b (f(x))^2\\,dx$. Kvadrera funktionsuttrycket först innan du tar fram den primitiva funktionen.';
  }

  if (/integral|primitiv|area\s+under|area\s+mellan/.test(combined)) {
    return 'Bestäm först en primitiv funktion $F(x)$ där $F\'(x) = f(x)$, och beräkna sedan $\\int_a^b f(x)\\,dx = F(b) - F(a)$ (övre gräns minus undre gräns).';
  }

  if (
    /derivat|deriver|tangent|extrempunkt|växande|avtagande|ändringshastighet/.test(
      combined
    )
  ) {
    if (/produkt|kvot|kedjeregeln|sammansatt|e\^|\\ln|\\sin|\\cos/.test(combined)) {
      return 'Välj rätt deriveringsregel ur formelbladet (produktregeln, kvotregeln eller kedjeregeln för inre och yttre derivata). Vid extrempunkter gäller $f\'(x) = 0$.';
    }
    return 'Derivera term för term med potensregeln $D(x^n) = n x^{n-1}$. Sätt $f\'(x) = 0$ om du söker extrempunkter eller horisontell tangent.';
  }

  if (/andragrad|parabel|pq|nollställe|symmetrilinje/.test(combined)) {
    return 'Skriv ekvationen på normalform $x^2 + px + q = 0$ (dividera bort koefficienten framför $x^2$ först) och använd $pq$-formeln $x = -\\frac{p}{2} \\pm \\sqrt{\\left(\\frac{p}{2}\\right)^2 - q}$.';
  }

  if (
    /logaritm|exponential|\\lg|\\ln|halveringstid|fördubblingstid/.test(combined)
  ) {
    return 'Ställ upp sambandet på formen $y = C \\cdot a^x$. När obekanten sitter i exponenten använder du logaritmlagen $\\lg(a^x) = x \\cdot \\lg a$ (eller $\\ln(e^x) = x$).';
  }

  if (
    /trigonometri|enhetscirkel|sinussats|cosinussats|areasats|radian/.test(
      combined
    )
  ) {
    return 'Rita en skiss av triangeln eller enhetscirkeln. Välj mellan rätvinklig trigonometri, areasatsen $T = \\frac{ab\\sin C}{2}$, sinussatsen eller cosinussatsen beroende på vilka sidor och vinklar som är kända.';
  }

  if (/komplex|de\s*moivre|polär|imaginär|konjugat/.test(combined)) {
    return 'Skriv talet på formen $z = a + bi$ (med $i^2 = -1$) eller på polär form $z = r(\\cos v + i\\sin v)$, där absolutbeloppet är $|z| = \\sqrt{a^2 + b^2}$.';
  }

  if (/vektor|komposant|skalärprodukt/.test(combined)) {
    return 'Skriv vektorerna i komposantform $\\vec{u} = (x, y)$. Längden ges av $|\\vec{u}| = \\sqrt{x^2 + y^2}$ och skalärprodukten av $\\vec{u} \\cdot \\vec{v} = x_1 x_2 + y_1 y_2 = |\\vec{u}||\\vec{v}|\\cos v$.';
  }

  if (/induktion/.test(combined)) {
    return 'Genomför ett induktionsbevis i tre delar: 1) Visa att påståendet stämmer för basfallet $n = 1$, 2) Formulera induktionsantagandet för $n = p$, 3) Visa att det då även gäller för $n = p + 1$.';
  }

  if (/kongruens|\\pmod|delbar|primtal|euklides/.test(combined)) {
    return 'Använd kongruensräkningens lagar ($a \\equiv b \\pmod m \\Rightarrow a^n \\equiv b^n \\pmod m$) och försök hitta en potens som är kongruent med $1$ eller $-1$ modulo $m$.';
  }

  if (/talföljd|summa|aritmetisk|geometrisk/.test(combined)) {
    return 'Avgör om talföljden är aritmetisk (konstant differens $d$) eller geometrisk (konstant kvot $k$) och använd summationsformeln $S_n = \\frac{n(a_1 + a_n)}{2}$ respektive $S_n = \\frac{a_1(k^n - 1)}{k - 1}$ ur formelbladet.';
  }

  if (/sannolikhet|kombinatorik|träddiagram|utfall|komplement/.test(combined)) {
    return 'Rita ett träddiagram eller tabell över utfallen. Använd $P(\\text{händelse}) = \\frac{\\text{gynnsamma utfall}}{\\text{möjliga utfall}}$ och komplementhändelsen $P(\\text{inte } A) = 1 - P(A)$ vid uttryck som "minst en".';
  }

  if (
    /geometri|likformig|pythagoras|volym|area|omkrets|cirkel|skala/.test(
      combined
    )
  ) {
    return 'Rita en tydlig figur och markera kända mått. Kontrollera om du kan använda likformighet, Pythagoras sats $a^2 + b^2 = c^2$ eller sambandet mellan längdskala $k$, areaskala $k^2$ och volymskala $k^3$.';
  }

  if (
    /procent|förändringsfaktor|statistik|medelvärde|median|standardavvikelse/.test(
      combined
    )
  ) {
    return 'Översätt procentuella förändringar till förändringsfaktorer och använd $\\text{nytt värde} = \\text{gammalt värde} \\cdot \\text{förändringsfaktor}$.';
  }

  if (/algebra|ekvation|olikhet|uttryck|förenkla|faktorisera/.test(combined)) {
    return 'Förenkla båda leden steg för steg och kontrollera om kvadreringsreglerna $(a \\pm b)^2 = a^2 \\pm 2ab + b^2$, konjugatregeln $(a+b)(a-b) = a^2 - b^2$ eller nollproduktmetoden kan användas.';
  }

  return 'Börja med att införa tydliga variabler för det som söks, rita en enkel skiss i kladdblocket och ställ upp ett matematiskt samband utifrån uppgiftens givna värden.';
}

export function getTaskHint(
  task: MathTask & { hint?: string }
): TaskHintResult {
  const resolvedSubtopic = getTaskSubtopic(task);
  const formulaTip = getTopicFormulaTip(
    task.topic,
    task.prompt,
    resolvedSubtopic
  );
  const autoFirstStep = extractSafeFirstStep(task.solution, task.shortAnswer);
  const customHint = task.hint?.trim();

  if (customHint) {
    const parts = customHint
      .split('||')
      .map((p) => p.trim())
      .filter(Boolean);

    if (parts.length >= 2) {
      return {
        step1: parts[0],
        step2: parts.slice(1).join('\n\n'),
        customHint,
        firstStep: parts.slice(1).join('\n\n'),
        formulaTip,
      };
    }

    const singleCustom = parts[0] ?? customHint;
    const distinctAutoStep =
      autoFirstStep &&
      normalizeForComparison(autoFirstStep) !==
        normalizeForComparison(singleCustom)
        ? autoFirstStep
        : undefined;

    return {
      step1: singleCustom,
      step2: distinctAutoStep,
      customHint: singleCustom,
      firstStep: distinctAutoStep,
      formulaTip,
    };
  }

  const distinctStep2 =
    autoFirstStep &&
    normalizeForComparison(autoFirstStep) !== normalizeForComparison(formulaTip)
      ? autoFirstStep
      : undefined;

  return {
    step1: formulaTip,
    step2: distinctStep2,
    firstStep: distinctStep2,
    formulaTip,
  };
}