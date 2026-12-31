import type { CourseName, MathTask } from '../types';

function buildSearchText(
  task: Pick<MathTask, 'prompt' | 'solution' | 'shortAnswer'>
): string {
  return `${task.prompt ?? ''} ${task.solution ?? ''} ${task.shortAnswer ?? ''}`.toLowerCase();
}

const COURSE_TOPIC_SUBTOPICS: Partial<
  Record<CourseName, Record<string, string[]>>
> = {
  'Matematik – nivå 1b': {
    'Taluppfattning och aritmetik': [
      'Potenser, rötter & tiopotenser',
      'Ränta, lån & index',
      'Procent & förändringsfaktor',
      'Bråk & talförståelse',
    ],
    'Algebra och ekvationer': [
      'Algebraiska uttryck & förenkling',
      'Linjära ekvationer & formelhantering',
      'Linjära olikheter',
      'Potensekvationer',
    ],
    Geometri: [
      'Pythagoras sats, trianglar & area/volym',
    ],
    'Samband och förändring': [
      'Procent, förändringsfaktor & lån',
      'Linjära funktioner & räta linjen',
      'Exponential- & potensfunktioner',
      'Funktionsbegreppet & grafer',
    ],
    'Sannolikhet och statistik': [
      'Sannolikhet i flera steg',
      'Statistik & granskning',
    ],
  },
  'Matematik – nivå 1c': {
    'Taluppfattning och aritmetik': [
      'Potenser, rötter & tiopotenser',
      'Ränta, lån & index',
      'Procent & förändringsfaktor',
      'Bråk & talförståelse',
    ],
    'Algebra och ekvationer': [
      'Algebraiska uttryck & förenkling',
      'Linjära ekvationer & formelhantering',
      'Linjära olikheter',
      'Potensekvationer',
    ],
    Geometri: [
      'Trigonometri (sin, cos, tan)',
      'Vektorer',
      'Pythagoras sats, trianglar & area/volym',
    ],
    'Samband och förändring': [
      'Procent, förändringsfaktor & lån',
      'Linjära funktioner & räta linjen',
      'Exponential- & potensfunktioner',
      'Funktionsbegreppet & grafer',
    ],
    'Sannolikhet och statistik': [
      'Sannolikhet i flera steg',
      'Statistik & granskning',
    ],
  },
  'Matematik – nivå 2b': {
    'Algebra och ekvationer': [
      'Linjära ekvationssystem',
      'Kvadrerings- & konjugatreglerna',
      'Linjära ekvationer & formelhantering',
    ],
    'Andragradsfunktioner och andragradsekvationer': [
      'Andragradsekvationer & pq-formeln',
      'Andragradsfunktioner & grafer',
    ],
    'Exponential- och logaritmfunktioner': [
      'Exponentialekvationer',
      'Logaritmer & logaritmlagarna',
    ],
    'Geometri och koordinatgeometri': [
      'Cirkelns satser & likformighet',
      'Koordinatgeometri',
      'Pythagoras sats, trianglar & area/volym',
      'Logik & bevis',
    ],
    Statistik: [
      'Normalfördelning & standardavvikelse',
      'Linjär regression & korrelation',
      'Statistik & granskning',
    ],
  },
  'Matematik – nivå 2c': {
    'Algebra och ekvationer': [
      'Linjära ekvationssystem',
      'Kvadrerings- & konjugatreglerna',
      'Rotekvationer',
      'Linjära ekvationer & formelhantering',
    ],
    'Andragradsfunktioner och andragradsekvationer': [
      'Andragradsekvationer & pq-formeln',
      'Andragradsfunktioner & grafer',
      'Komplexa rötter',
    ],
    'Exponential- och logaritmfunktioner': [
      'Exponentialekvationer',
      'Logaritmer & logaritmlagarna',
    ],
    'Geometri och koordinatgeometri': [
      'Cirkelns satser & likformighet',
      'Koordinatgeometri',
      'Pythagoras sats, trianglar & area/volym',
      'Logik & bevis',
    ],
    Statistik: [
      'Normalfördelning & standardavvikelse',
      'Linjär regression & korrelation',
      'Statistik & granskning',
    ],
  },
  'Matematik – fortsättning nivå 1b': {
    'Algebra och polynom': [
      'Polynom & rationella uttryck',
      'Kvadrerings- & konjugatreglerna',
    ],
    'Gränsvärden och derivata': [
      'Gränsvärden & derivatans definition',
      'Deriveringsregler',
    ],
    'Derivatan och funktioner': [
      'Extrempunkter, teckenstudium & optimering',
      'Deriveringsregler',
    ],
    'Integral och primitiv funktion': [
      'Primitiva funktioner',
      'Bestämda integraler & areaberäkning',
    ],
  },
  'Matematik – fortsättning nivå 1c': {
    'Algebra och polynom': [
      'Polynom & rationella uttryck',
      'Absolutbelopp',
      'Kvadrerings- & konjugatreglerna',
    ],
    Trigonometri: [
      'Enhetscirkeln & trigonometriska ekvationer',
      'Sinus-, cosinus- & areasatsen',
    ],
    'Gränsvärden och derivata': [
      'Gränsvärden & derivatans definition',
      'Deriveringsregler',
    ],
    'Derivatan och funktioner': [
      'Extrempunkter, teckenstudium & optimering',
      'Deriveringsregler',
    ],
    'Integral och primitiv funktion': [
      'Primitiva funktioner',
      'Bestämda integraler & areaberäkning',
    ],
  },
  'Matematik – fortsättning nivå 2': {
    Trigonometri: [
      'Enhetscirkeln & trigonometriska ekvationer',
      'Trigonometriska formler & identiteter',
      'Trigonometriska funktioner & radianer',
    ],
    'Derivata och differentialekvationer': [
      'Deriveringsregler',
      'Produkt-, kvot- & kedjeregeln',
      'Extrempunkter, teckenstudium & optimering',
    ],
    'Integraler & rotationsvolymer': [
      'Primitiva funktioner',
      'Bestämda integraler & areaberäkning',
      'Rotationsvolymer',
    ],
    'Komplexa tal & polynomekvationer': [
      'Rektangulär form & komplexa rötter',
      'Polär form & de Moivres formel',
      'Polynomekvationer & faktorsatsen',
    ],
  },
  'Matematik – fördjupning': {
    Differentialekvationer: [
      'Begrepp, uppställning & verifiering',
      'Linjära differentialekvationer av första ordningen',
      'Linjära differentialekvationer av andra ordningen',
      'Digitala & numeriska lösningsmetoder',
    ],
    'Bevisföring och logik': [
      'Direkt, indirekt & motsägelsebevis',
      'Matematisk induktion',
    ],
    Talteori: [
      'Talbaser, delbarhet & primtal',
      'Kongruensräkning',
    ],
    'Kombinatorik och mängdlära': [
      'Permutationer, kombinationer & binomialsatsen',
      'Mängdlära & lådprincipen',
    ],
    'Talföljder och rekursion': [
      'Rekursiva talföljder & differensekvationer',
    ],
    'Fördjupad analys': [
      'Gränsvärden & derivatans definition',
      'Produkt-, kvot- & kedjeregeln',
      'Differentialekvationer',
      'Bestämda integraler & areaberäkning',
      'Matematisk modellering, programmering & historia',
    ],
  },
};

const GENERIC_TOPIC_SUBTOPICS: Record<string, string[]> = {
  'Taluppfattning och aritmetik': [
    'Potenser, rötter & tiopotenser',
    'Ränta, lån & index',
    'Procent & förändringsfaktor',
    'Bråk & talförståelse',
  ],
  'Algebra och ekvationer': [
    'Algebraiska uttryck & förenkling',
    'Linjära ekvationer & formelhantering',
    'Linjära ekvationssystem',
    'Linjära olikheter',
    'Kvadrerings- & konjugatreglerna',
    'Potensekvationer',
    'Rotekvationer',
  ],
  Geometri: [
    'Trigonometri (sin, cos, tan)',
    'Vektorer',
    'Pythagoras sats, trianglar & area/volym',
    'Cirkelns satser & likformighet',
    'Koordinatgeometri',
    'Logik & bevis',
  ],
  'Samband och förändring': [
    'Procent, förändringsfaktor & lån',
    'Linjära funktioner & räta linjen',
    'Exponential- & potensfunktioner',
    'Funktionsbegreppet & grafer',
  ],
  'Sannolikhet och statistik': [
    'Sannolikhet i flera steg',
    'Normalfördelning & standardavvikelse',
    'Linjär regression & korrelation',
    'Statistik & granskning',
  ],
  'Andragradsfunktioner och andragradsekvationer': [
    'Andragradsekvationer & pq-formeln',
    'Andragradsfunktioner & grafer',
    'Komplexa rötter',
  ],
  'Exponential- och logaritmfunktioner': [
    'Exponentialekvationer',
    'Logaritmer & logaritmlagarna',
  ],
  'Geometri och koordinatgeometri': [
    'Cirkelns satser & likformighet',
    'Koordinatgeometri',
    'Pythagoras sats, trianglar & area/volym',
    'Logik & bevis'
  ],
  Statistik: [
    'Normalfördelning & standardavvikelse',
    'Linjär regression & korrelation',
    'Statistik & granskning',
  ],
  'Algebra och polynom': [
    'Polynom & rationella uttryck',
    'Absolutbelopp',
    'Kvadrerings- & konjugatreglerna',
  ],
  Trigonometri: [
    'Enhetscirkeln & trigonometriska ekvationer',
    'Sinus-, cosinus- & areasatsen',
    'Trigonometriska formler & identiteter',
    'Trigonometriska funktioner & radianer',
  ],
  'Gränsvärden och derivata': [
    'Gränsvärden & derivatans definition',
    'Deriveringsregler',
  ],
  'Derivatan och funktioner': [
    'Extrempunkter, teckenstudium & optimering',
    'Deriveringsregler',
  ],
  'Integral och primitiv funktion': [
    'Primitiva funktioner',
    'Bestämda integraler & areaberäkning',
  ],
  'Derivata och differentialekvationer': [
    'Deriveringsregler',
    'Produkt-, kvot- & kedjeregeln',
    'Extrempunkter, teckenstudium & optimering',
    'Differentialekvationer',
  ],
  'Integraler & rotationsvolymer': [
    'Primitiva funktioner',
    'Bestämda integraler & areaberäkning',
    'Rotationsvolymer',
  ],
  'Komplexa tal & polynomekvationer': [
    'Rektangulär form & komplexa rötter',
    'Polär form & de Moivres formel',
    'Polynomekvationer & faktorsatsen',
  ],
  'Bevisföring och logik': [
    'Direkt, indirekt & motsägelsebevis',
    'Matematisk induktion',
  ],
  Talteori: [
    'Delbarhet, primtal & Euklides algoritm',
    'Kongruensräkning',
  ],
  'Kombinatorik och mängdlära': [
    'Permutationer, kombinationer & binomialsatsen',
    'Mängdlära & lådprincipen',
  ],
  'Talföljder och rekursion': [
    'Rekursiva talföljder & differensekvationer',
  ],
  'Fördjupad analys': [
    'Gränsvärden & derivatans definition',
    'Produkt-, kvot- & kedjeregeln',
    'Differentialekvationer',
    'Bestämda integraler & areaberäkning',
  ],
};

/**
 * Returnerar momenten för ett givet ämnesområde och kurs.
 */
export function getSubtopicsForTopic(
  topic: string,
  course?: CourseName,
  existingTasks?: MathTask[]
): string[] {
  const courseDefined = course
    ? COURSE_TOPIC_SUBTOPICS[course]?.[topic]
    : undefined;

  if (courseDefined) {
    return [...courseDefined];
  }

  const result: string[] = [];
  const seen = new Set<string>();

  const addUnique = (name?: string) => {
    const cleaned = (name ?? '').trim();
    if (!cleaned || seen.has(cleaned)) return;
    seen.add(cleaned);
    result.push(cleaned);
  };

  const baseList = GENERIC_TOPIC_SUBTOPICS[topic] ?? [];
  for (const item of baseList) {
    addUnique(item);
  }

  if (existingTasks && result.length === 0) {
    for (const t of existingTasks) {
      if (t.topic !== topic) continue;
      if (course && t.course && t.course !== course) continue;
      addUnique(getTaskSubtopic(t));
    }
  }

  return result;
}

function classifyTaskText(
  task: Pick<
    MathTask,
    'course' | 'topic' | 'prompt' | 'solution' | 'shortAnswer'
  >,
  allowedSet?: Set<string>
): string {
  const topic = (task.topic ?? '').trim();
  const topicLower = topic.toLowerCase();
  const text = buildSearchText(task);
  const isAllowed = (candidate: string) =>
    !allowedSet || allowedSet.has(candidate);

  // --- TALUPPFATTNING OCH ARITMETIK ---
  if (topicLower.includes('taluppfattning') || topicLower.includes('aritmetik')) {
    if (
      isAllowed('Talbaser, primtal & delbarhet') &&
      /\b(?:talbas|binär|hexadecimal|primtal|delbar|delare|sgd|mgn|primtalsfaktor)\b/.test(
        text
      )
    ) {
      return 'Talbaser, primtal & delbarhet';
    }
    if (
      isAllowed('Potenser, rötter & tiopotenser') &&
      (/\\sqrt|√|\b(?:potens|tiopotens|grundpotensform|prefix|exponent|roten ur|kvadratrot)\b|\^\s*\{?-?\d/.test(
        text
      ))
    ) {
      return 'Potenser, rötter & tiopotenser';
    }
    if (
      isAllowed('Ränta, lån & index') &&
      /\b(?:ränta|amortering|lån|skuld|index|kpi)\b/.test(text)
    ) {
      return 'Ränta, lån & index';
    }
    if (
      isAllowed('Procent & förändringsfaktor') &&
      /%|\b(?:procent|promille|ppm|procentenhet|förändringsfaktor|rabatt|moms)\b/.test(
        text
      )
    ) {
      return 'Procent & förändringsfaktor';
    }
    return 'Bråk & talförståelse';
  }

  // --- ALGEBRA OCH EKVATIONER / POLYNOM ---
  if (topicLower.includes('algebra') || topicLower.includes('polynom')) {
    if (
      isAllowed('Linjära ekvationssystem') &&
      /\b(?:ekvationssystem|substitutionsmetod|additionsmetod)\b/.test(text)
    ) {
      return 'Linjära ekvationssystem';
    }
    if (
      isAllowed('Linjära olikheter') &&
      (/\b(?:olikhet|intervall)\b/.test(text) || /\\le\b|\\ge\b|[<>≤≥]/.test(text))
    ) {
      return 'Linjära olikheter';
    }
    if (
      isAllowed('Kvadrerings- & konjugatreglerna') &&
      /\b(?:kvadreringsregel|konjugatregel)\b/.test(text)
    ) {
      return 'Kvadrerings- & konjugatreglerna';
    }
    if (
      isAllowed('Rotekvationer') &&
      (/\b(?:rotekvation|falsk rot)\b/.test(text) || /\\sqrt|√/.test(text))
    ) {
      return 'Rotekvationer';
    }
    if (isAllowed('Absolutbelopp')) {
      const textWithoutDerivMag = text
        .replace(/\\(?:left|right)\s*\|/g, '|')
        .replace(/\|\s*[a-zåäö]\s*'+?\s*\([^|()]*\)\s*\|/g, '');
      if (
        /\babsolutbelopp/.test(text) ||
        /\\vert\b/.test(text) ||
        /\|[^|\n]+\|/.test(textWithoutDerivMag)
      ) {
        return 'Absolutbelopp';
      }
    }
    if (
      isAllowed('Polynom & rationella uttryck') &&
      /\b(?:rationell|polynom|faktorsats|polynomdivision)\b/.test(text)
    ) {
      return 'Polynom & rationella uttryck';
    }
    if (
      isAllowed('Potensekvationer') &&
      (/\b(?:potensekvation)\b/.test(text) || /[a-z]\s*\^\s*\{?[2-9]/.test(text))
    ) {
      return 'Potensekvationer';
    }
    if (
      isAllowed('Algebraiska uttryck & förenkling') &&
      /\b(?:förenkla|utveckla|bryt ut|faktorisera|uttryck)\b/.test(text) &&
      !/=/.test(task.prompt ?? '')
    ) {
      return 'Algebraiska uttryck & förenkling';
    }
    return 'Linjära ekvationer & formelhantering';
  }

  // --- GEOMETRI (1c) & GEOMETRI OCH KOORDINATGEOMETRI (2c) ---
  if (topicLower.includes('geometri')) {
    if (
      isAllowed('Trigonometri (sin, cos, tan)') &&
      (/\\(?:sin|cos|tan)\b/.test(text) ||
        /\b(?:sin|cos|tan)\s*(?:\(|[a-z0-9\\])|\b(?:sinus|cosinus|tangens|motstående|närliggande)\b/.test(
          text
        ))
    ) {
      return 'Trigonometri (sin, cos, tan)';
    }
    if (
      isAllowed('Vektorer') &&
      (/\\(?:vec|overrightarrow)\b/.test(text) ||
        /\b(?:vektor(?:er|n|erna)?|skalär(?:produkt)?|riktad sträcka)\b/.test(
          text
        ))
    ) {
      return 'Vektorer';
    }
    if (
      isAllowed('Cirkelns satser & likformighet') &&
      /\b(?:randvinkel|medelpunktsvinkel|korda|kordasats|bisektris|likformig|kongruent|parallelltransversal|topptriangel|yttervinkel|cirkel(?:n|ns)?)\b/.test(
        text
      )
    ) {
      return 'Cirkelns satser & likformighet';
    }
    if (
      isAllowed('Koordinatgeometri') &&
      /\b(?:avståndsformel|mittpunktsformel|koordinatsystem|koordinat(?:er|erna)?|räta linjen|riktningskoefficient)\b/.test(
        text
      )
    ) {
      return 'Koordinatgeometri';
    }
    if (
      isAllowed('Logik & bevis') &&
      (/\b(?:bevisa|bevis|implikation|ekvivalens|kontrapositiv|motexempel|logik|visa att)\b/.test(
        text
      ) ||
        /\\(?:Rightarrow|Leftrightarrow|implies|iff)/.test(text))
    ) {
      return 'Logik & bevis';
    }
    return 'Pythagoras sats, trianglar & area/volym';
  }

  // --- SAMBAND OCH FÖRÄNDRING ---
  if (topicLower.includes('samband') || topicLower.includes('förändring')) {
    if (
      isAllowed('Procent, förändringsfaktor & lån') &&
      /%|\b(?:procent|promille|ppm|procentenhet|förändringsfaktor|ränta|amortering|lån|index)\b/.test(
        text
      )
    ) {
      return 'Procent, förändringsfaktor & lån';
    }
    if (
      isAllowed('Exponential- & potensfunktioner') &&
      (/\b(?:exponentialfunktion|potensfunktion|halveringstid|fördubblingstid)\b/.test(
        text
      ) ||
        /\^\s*\{?x/.test(text))
    ) {
      return 'Exponential- & potensfunktioner';
    }
    if (
      isAllowed('Linjära funktioner & räta linjen') &&
      (/\b(?:riktningskoefficient|k-värde|m-värde|rät linje|linjär|proportionalitet)\b/.test(
        text
      ) ||
        /kx\s*[+-]/.test(text))
    ) {
      return 'Linjära funktioner & räta linjen';
    }
    return 'Funktionsbegreppet & grafer';
  }

  // --- SANNOLIKHET OCH STATISTIK (1c) & STATISTIK (2c) ---
  if (topicLower.includes('sannolikhet') || topicLower.includes('statistik')) {
    if (
      isAllowed('Normalfördelning & standardavvikelse') &&
      /\b(?:normalfördelning|normalfördelad|standardavvikelse)\b/.test(text)
    ) {
      return 'Normalfördelning & standardavvikelse';
    }
    if (
      isAllowed('Linjär regression & korrelation') &&
      /\b(?:regression|korrelation|anpassad linje|minsta kvadrat)\b/.test(text)
    ) {
      return 'Linjär regression & korrelation';
    }
    if (
      isAllowed('Sannolikhet i flera steg') &&
      /\b(?:sannolikhet|träddiagram|beroende|oberoende|återläggning|tärning|kortlek|slumpförsök)\b/.test(
        text
      )
    ) {
      return 'Sannolikhet i flera steg';
    }
    return 'Statistik & granskning';
  }

  // --- ANDRAGRADSFUNKTIONER (2c) ---
  if (topicLower.includes('andragrad')) {
    if (
      isAllowed('Komplexa rötter') &&
      (/\b(?:komplex|imaginär)\b/.test(text) || /\d\s*i\b|\bi\s*\^/.test(text))
    ) {
      return 'Komplexa rötter';
    }
    if (
      isAllowed('Andragradsfunktioner & grafer') &&
      /\b(?:extrempunkt|minimipunkt|maximipunkt|symmetrilinje|parabel|vertex)\b/.test(
        text
      )
    ) {
      return 'Andragradsfunktioner & grafer';
    }
    return 'Andragradsekvationer & pq-formeln';
  }

  // --- EXPONENTIAL- OCH LOGARITMFUNKTIONER (2c) ---
  if (topicLower.includes('logaritm')) {
    if (
      isAllowed('Logaritmer & logaritmlagarna') &&
      (/\\lg\b/.test(text) || /\b(?:lg|logaritm|logaritmlag)\b/.test(text))
    ) {
      return 'Logaritmer & logaritmlagarna';
    }
    return 'Exponentialekvationer';
  }

  // --- TRIGONOMETRI (Fortsättning 1c & 2) ---
  if (topicLower.includes('trigonometri')) {
    if (
      isAllowed('Sinus-, cosinus- & areasatsen') &&
      /\b(?:sinussats|cosinussats|areasats)\w*/.test(text)
    ) {
      return 'Sinus-, cosinus- & areasatsen';
    }
    if (
      isAllowed('Trigonometriska formler & identiteter') &&
      /\b(?:additionsformel|additionsformler|dubbla vinkeln|trigonometriska ettan)\w*/.test(
        text
      )
    ) {
      return 'Trigonometriska formler & identiteter';
    }
    if (
      isAllowed('Trigonometriska funktioner & radianer') &&
      (/\b(?:amplitud|period|fasförskjutning|radian)\w*/.test(text) ||
        /\\pi/.test(text))
    ) {
      return 'Trigonometriska funktioner & radianer';
    }
    return 'Enhetscirkeln & trigonometriska ekvationer';
  }

  // --- DERIVATA OCH DIFFERENTIALEKVATIONER ---
  if (topicLower.includes('derivata') || topicLower.includes('gränsvärde')) {
    if (
      isAllowed('Differentialekvationer') &&
      /\b(?:differentialekvation|begynnelsevillkor|partikulärlösning)\b/.test(
        text
      )
    ) {
      return 'Differentialekvationer';
    }
    if (
      isAllowed('Produkt-, kvot- & kedjeregeln') &&
      /\b(?:kedjeregel\w*|produktregel\w*|kvotregel\w*|inre derivata|yttre derivata|sammansatt funktion)\b/.test(
        text
      )
    ) {
      return 'Produkt-, kvot- & kedjeregeln';
    }
    if (
      isAllowed('Extrempunkter, teckenstudium & optimering') &&
      /\b(?:extrempunkt|maximum|minimum|terrasspunkt|teckentabell|teckenstudium|andraderivata|optimering)\b/.test(
        text
      )
    ) {
      return 'Extrempunkter, teckenstudium & optimering';
    }
    if (
      isAllowed('Gränsvärden & derivatans definition') &&
      (/\b(?:gränsvärde|ändringskvot|derivatans definition|kontinuerlig|asymptot)\b/.test(
        text
      ) ||
        /\\lim/.test(text))
    ) {
      return 'Gränsvärden & derivatans definition';
    }
    return 'Deriveringsregler';
  }

  // --- INTEGRALER & ROTATIONSVOLYMER ---
  if (topicLower.includes('integral')) {
    if (
      isAllowed('Rotationsvolymer') &&
      /\b(?:rotationsvolym|rotationskropp|skivmetod)\b/.test(text)
    ) {
      return 'Rotationsvolymer';
    }
    if (
      isAllowed('Primitiva funktioner') &&
      /\b(?:primitiv funktion)\b/.test(text)
    ) {
      return 'Primitiva funktioner';
    }
    return 'Bestämda integraler & areaberäkning';
  }

  // --- KOMPLEXA TAL ---
  if (topicLower.includes('komplex')) {
    if (
      isAllowed('Polär form & de Moivres formel') &&
      /\b(?:polär|argument|de moivre)\b/.test(text)
    ) {
      return 'Polär form & de Moivres formel';
    }
    if (
      isAllowed('Polynomekvationer & faktorsatsen') &&
      /\b(?:faktorsats|polynomdivision|polynomekvation)\b/.test(text)
    ) {
      return 'Polynomekvationer & faktorsatsen';
    }
    return 'Rektangulär form & komplexa rötter';
  }

  // --- FÖRDJUPNING ---
  if (topicLower === 'differentialekvationer') {
    if (
      isAllowed('Digitala & numeriska lösningsmetoder') &&
      /\b(?:digital|numerisk|euler|eulers|riktningsfält|programmering|python|cas|geogebra)\b/.test(
        text
      )
    ) {
      return 'Digitala & numeriska lösningsmetoder';
    }
    if (
      isAllowed('Linjära differentialekvationer av andra ordningen') &&
      (/y''|\\frac\{d\^2|andra ordningen|karaktäristisk\s*ekvation/.test(text))
    ) {
      return 'Linjära differentialekvationer av andra ordningen';
    }
    if (
      isAllowed('Linjära differentialekvationer av första ordningen') &&
      (/\b(?:första ordningen|integrerande faktor|homogen|inhomogen|partikulärlösning|allmän lösning)\b/.test(
        text
      ) ||
        /y'\s*[+=-]/.test(text))
    ) {
      return 'Linjära differentialekvationer av första ordningen';
    }
    return 'Begrepp, uppställning & verifiering';
  }
  if (topicLower.includes('bevisföring')) {
    if (/\b(?:induktion|basfall)\b/.test(text)) return 'Matematisk induktion';
    return 'Direkt, indirekt & motsägelsebevis';
  }
  if (topicLower.includes('talteori')) {
    if (/\b(?:kongruens|modulo)\w*/.test(text) || /\\pmod|\\equiv/.test(text)) {
      return 'Kongruensräkning';
    }
    return isAllowed('Talbaser, delbarhet & primtal')
      ? 'Talbaser, delbarhet & primtal'
      : 'Delbarhet, primtal & Euklides algoritm';
  }
  if (topicLower.includes('kombinatorik')) {
    if (
      /\b(?:mängd|snitt|union|komplement|lådprincip)\b/.test(text) ||
      /\\cup|\\cap/.test(text)
    ) {
      return 'Mängdlära & lådprincipen';
    }
    return 'Permutationer, kombinationer & binomialsatsen';
  }
  if (topicLower.includes('talföljd') || topicLower.includes('rekursion')) {
    return 'Rekursiva talföljder & differensekvationer';
  }

  return topic || 'Allmänt';
}

function normalizeLabel(s: string): string {
  return s
    .toLowerCase()
    .replace(/[-–—&,()/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Försöker mappa ett sparat delmomentnamn (t.ex. "Areasatsen")
 * till ett av kursens tillåtna sammanslagna momentnamn.
 */
function matchExplicitToAllowed(
  explicit: string,
  courseAllowed: string[],
  topic: string,
  course?: CourseName
): string | undefined {
  if (!explicit) return undefined;

  // 1. Exakt match
  if (courseAllowed.includes(explicit)) return explicit;

  const expNorm = normalizeLabel(explicit);

  // 2. Case-/tecken-okänslig match
  const exactNorm = courseAllowed.find((a) => normalizeLabel(a) === expNorm);
  if (exactNorm) return exactNorm;

  // 3. Klassificera själva subtopic-strängen som om den vore uppgiftstext
  const allowedSet = new Set(courseAllowed);
  const fromText = classifyTaskText(
    {
      course,
      topic,
      prompt: explicit,
      solution: '',
      shortAnswer: '',
    },
    allowedSet
  );
  if (allowedSet.has(fromText)) return fromText;

  // 4. Delsträngsmatch om explicit är ett entydigt delord av ett tillåtet moment
  const expWords = expNorm.split(' ').filter((w) => w.length >= 4);
  if (expWords.length > 0) {
    const partialMatches = courseAllowed.filter((allowed) => {
      const aNorm = normalizeLabel(allowed);
      return expWords.every((w) =>
        aNorm.includes(w.slice(0, Math.max(4, w.length - 2)))
      );
    });
    if (partialMatches.length === 1) {
      return partialMatches[0];
    }
  }

  return undefined;
}

/**
 * Returnerar uppgiftens moment – garanterat inom kursens och
 * ämnesområdets tillåtna momentlista när en sådan finns definierad.
 */
export function getTaskSubtopic(
  task: Pick<
    MathTask,
    'course' | 'topic' | 'subtopic' | 'prompt' | 'solution' | 'shortAnswer'
  >,
  activeCourse?: CourseName
): string {
  const topic = (task.topic ?? '').trim();
  const explicit = (task.subtopic ?? '').trim();
  const effectiveCourse = activeCourse ?? task.course;
  const courseAllowed = effectiveCourse
    ? COURSE_TOPIC_SUBTOPICS[effectiveCourse]?.[topic]
    : undefined;

  if (courseAllowed && courseAllowed.length > 0) {
    const matched = matchExplicitToAllowed(
      explicit,
      courseAllowed,
      topic,
      effectiveCourse
    );
    if (matched) return matched;

    const allowedSet = new Set(courseAllowed);
    const classified = classifyTaskText(task, allowedSet);
    return allowedSet.has(classified) ? classified : courseAllowed[0];
  }

  if (explicit) return explicit;
  return classifyTaskText(task);
}