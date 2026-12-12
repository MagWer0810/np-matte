export interface FormulaItem {
  label: string;
  tex: string;
  note?: string;
}

export interface FormulaSection {
  id: string;
  title: string;
  keywords: string[];
  minLevel: 1 | 2 | 3 | 4 | 5;
  maxLevel?: 1 | 2 | 3 | 4 | 5;
  items: FormulaItem[];
}

const FORMULA_SECTIONS: FormulaSection[] = [
  {
    id: 'aritmetik-procent',
    title: 'Aritmetik, procent och potenser',
    keywords: ['aritmetik', 'taluppfattning', 'procent', 'ekonomisk', 'potens'],
    minLevel: 1,
    items: [
      {
        label: 'Förändringsfaktor (ff)',
        tex: '$\\text{Nytt värde} = \\text{Startvärde} \\cdot \\text{ff}$',
      },
      {
        label: 'Upprepad procentuell förändring',
        tex: '$y = C \\cdot a^x$',
        note: 'C = startvärde, a = förändringsfaktor, x = antal perioder',
      },
      {
        label: 'Potenslagar',
        tex: '$a^x \\cdot a^y = a^{x+y}$, $\\frac{a^x}{a^y} = a^{x-y}$, $(a^x)^y = a^{x \\cdot y}$',
      },
      {
        label: 'Potens av produkt och kvot',
        tex: '$(a \\cdot b)^x = a^x \\cdot b^x$, $\\left(\\frac{a}{b}\\right)^x = \\frac{a^x}{b^x}$',
      },
      {
        label: 'Nollexponent, negativ exponent och rot',
        tex: '$a^0 = 1 \\; (a \\neq 0)$, $a^{-x} = \\frac{1}{a^x}$, $a^{\\frac{1}{n}} = \\sqrt[n]{a} \\; (a \\ge 0)$',
      },
    ],
  },
  {
    id: 'algebra-polynom-1',
    title: 'Algebra och ekvationer (grund)',
    keywords: ['algebra', 'polynom', 'ekvation', 'olikhet', 'uttryck'],
    minLevel: 1,
    maxLevel: 1,
    items: [
      {
        label: 'Distributiva lagen',
        tex: '$a(b + c) = ab + ac$',
      },
      {
        label: 'Potenslagar',
        tex: '$a^x \\cdot a^y = a^{x+y}$, $\\frac{a^x}{a^y} = a^{x-y}$, $(a^x)^y = a^{x \\cdot y}$',
      },
      {
        label: 'Nollproduktmetoden',
        tex: '$A \\cdot B = 0 \\iff A = 0 \\text{ eller } B = 0$',
      },
    ],
  },
  {
    id: 'algebra-polynom-2',
    title: 'Algebra, polynom och andragradsekvationer',
    keywords: ['algebra', 'polynom', 'andragrad', 'rationella', 'kvadrering', 'konjugat'],
    minLevel: 2,
    items: [
      {
        label: 'Kvadreringsreglerna',
        tex: '$(a + b)^2 = a^2 + 2ab + b^2$, $(a - b)^2 = a^2 - 2ab + b^2$',
      },
      {
        label: 'Konjugatregeln',
        tex: '$(a + b)(a - b) = a^2 - b^2$',
      },
      {
        label: 'Andragradsekvationen $x^2 + px + q = 0$ (pq-formeln)',
        tex: '$x = -\\frac{p}{2} \\pm \\sqrt{\\left(\\frac{p}{2}\\right)^2 - q}$',
      },
      {
        label: 'Faktorisering av andragradspolynom',
        tex: '$ax^2 + bx + c = a(x - x_1)(x - x_2)$',
        note: 'där $x_1$ och $x_2$ är polynomets nollställen',
      },
      {
        label: 'Räkneregler för bråk och rationella uttryck',
        tex: '$\\frac{a}{b} \\pm \\frac{c}{d} = \\frac{ad \\pm bc}{bd}$, $\\frac{a}{b} \\cdot \\frac{c}{d} = \\frac{ac}{bd} \\; (b, d \\neq 0)$',
      },
    ],
  },
  {
    id: 'logaritmer',
    title: 'Exponentialekvationer och logaritmer',
    keywords: ['logaritm', 'exponential', 'algebra', 'polynom', 'samband'],
    minLevel: 2,
    items: [
      {
        label: 'Tiologaritmens definition ($y > 0$)',
        tex: '$y = 10^x \\iff x = \\lg y$',
      },
      {
        label: 'Logaritmlagarna ($x, y > 0$)',
        tex: '$\\lg(x \\cdot y) = \\lg x + \\lg y$, $\\lg\\left(\\frac{x}{y}\\right) = \\lg x - \\lg y$, $\\lg(x^p) = p \\cdot \\lg x$',
      },
      {
        label: 'Naturliga logaritmen ($y > 0$)',
        tex: '$y = e^x \\iff x = \\ln y$, $\\ln(e^x) = x$, $e^{\\ln y} = y$',
      },
    ],
  },
  {
    id: 'funktioner-samband',
    title: 'Funktioner och räta linjen',
    keywords: ['samband', 'funktion', 'linjära', 'förändring', 'graf', 'koordinat'],
    minLevel: 1,
    items: [
      {
        label: 'Räta linjens ekvation',
        tex: '$y = kx + m$, $k = \\frac{\\Delta y}{\\Delta x} = \\frac{y_2 - y_1}{x_2 - x_1}$',
      },
      {
        label: 'Vinkelräta linjer',
        tex: '$k_1 \\cdot k_2 = -1$',
      },
      {
        label: 'Exponentialfunktion och potensfunktion',
        tex: '$y = C \\cdot a^x$ respektive $y = C \\cdot x^a$',
      },
      {
        label: 'Symmetrilinje för parabeln $y = ax^2 + bx + c$',
        tex: '$x = -\\frac{b}{2a}$',
      },
    ],
  },
  {
    id: 'geometri-1',
    title: 'Geometri och trigonometri i rätvinklig triangel',
    keywords: ['geometri', 'trigonometri', 'area', 'volym', 'vinkel', 'triangel', 'cirkel'],
    minLevel: 1,
    items: [
      {
        label: 'Pythagoras sats (rätvinklig triangel med hypotenusa $c$)',
        tex: '$a^2 + b^2 = c^2$',
      },
      {
        label: 'Triangel och cirkel',
        tex: '$A_{\\text{triangel}} = \\frac{b \\cdot h}{2}$, $O_{\\text{cirkel}} = 2\\pi r = \\pi d$, $A_{\\text{cirkel}} = \\pi r^2$',
      },
      {
        label: 'Volym och begränsningsarea',
        tex: '$V_{\\text{prisma/cylinder}} = B \\cdot h$, $V_{\\text{pyramid/kon}} = \\frac{B \\cdot h}{3}$, $V_{\\text{klot}} = \\frac{4\\pi r^3}{3}$, $A_{\\text{klot}} = 4\\pi r^2$',
      },
      {
        label: 'Trigonometri i rätvinklig triangel',
        tex: '$\\sin v = \\frac{\\text{motstående katet}}{\\text{hypotenusan}}$, $\\cos v = \\frac{\\text{närliggande katet}}{\\text{hypotenusan}}$, $\\tan v = \\frac{\\text{motstående katet}}{\\text{närliggande katet}}$',
      },
      {
        label: 'Randvinkelsatsen',
        tex: '$u = 2v$',
        note: 'Medelpunktsvinkeln u är dubbelt så stor som randvinkeln v på samma cirkelbåge.',
      },
    ],
  },
  {
    id: 'trigonometri-3',
    title: 'Trigonometri i godtyckliga trianglar',
    keywords: ['trigonometri', 'geometri', 'areasatsen', 'sinussatsen', 'cosinussatsen'],
    minLevel: 3,
    items: [
      {
        label: 'Areasatsen',
        tex: '$T = \\frac{1}{2}ab\\sin C$',
      },
      {
        label: 'Sinussatsen',
        tex: '$\\frac{\\sin A}{a} = \\frac{\\sin B}{b} = \\frac{\\sin C}{c}$',
      },
      {
        label: 'Cosinussatsen',
        tex: '$a^2 = b^2 + c^2 - 2bc\\cos A$',
      },
      {
        label: 'Trigonometriska ettan',
        tex: '$\\sin^2 v + \\cos^2 v = 1$',
      },
    ],
  },
  {
    id: 'statistik-sannolikhet',
    title: 'Sannolikhet och statistik',
    keywords: ['sannolikhet', 'statistik', 'medelvärde', 'standardavvikelse', 'normalfördelning'],
    minLevel: 1,
    items: [
      {
        label: 'Klassisk sannolikhet och komplementhändelse',
        tex: '$P(A) = \\frac{\\text{antal gynnsamma utfall}}{\\text{antal möjliga utfall}}$, $P(\\text{inte } A) = 1 - P(A)$',
      },
      {
        label: 'Oberoende händelser',
        tex: '$P(A \\text{ och } B) = P(A) \\cdot P(B)$',
      },
      {
        label: 'Medelvärde och standardavvikelse (stickprov)',
        tex: '$\\bar{x} = \\frac{\\sum x_i}{n}$, $s = \\sqrt{\\frac{\\sum (x_i - \\bar{x})^2}{n - 1}}$',
      },
    ],
  },
  {
    id: 'derivata-integraler',
    title: 'Derivata och integraler',
    keywords: ['derivata', 'integral', 'förändringshastighet', 'primitiv', 'extrempunkt'],
    minLevel: 3,
    items: [
      {
        label: 'Derivatans definition',
        tex: '$f\'(x) = \\lim_{h \\to 0} \\frac{f(x+h) - f(x)}{h}$',
      },
      {
        label: 'Deriveringsregler (potens- och exponentialfunktioner)',
        tex: '$D(x^n) = n x^{n-1}$, $D(e^{kx}) = k e^{kx}$, $D(a^x) = a^x \\ln a$, $D(\\ln x) = \\frac{1}{x} \\; (x > 0)$',
      },
      {
        label: 'Integralkalkylens fundamentalsats',
        tex: '$\\int_a^b f(x)\\,dx = \\big[F(x)\\big]_a^b = F(b) - F(a)$, $F\'(x) = f(x)$',
      },
    ],
  },
  {
    id: 'logik-bevis',
    title: 'Matematisk logik och bevisföring',
    keywords: ['logik', 'bevis', 'resonemang', 'implikation', 'ekvivalens'],
    minLevel: 1,
    items: [
      {
        label: 'Implikation och ekvivalens',
        tex: '$A \\Rightarrow B \\; (\\text{om } A \\text{ så } B)$, $A \\iff B \\; (A \\text{ om och endast om } B)$',
      },
      {
        label: 'Jämna och udda heltal ($n \\in \\mathbb{Z}$)',
        tex: 'Jämnt tal: $2n$, Udda tal: $2n + 1$',
      },
    ],
  },
];

function detectCourseLevel(course?: string): 1 | 2 | 3 | 4 | 5 {
  const c = (course ?? '').toLowerCase();

  // Gy25-kursnamn
  if (c.includes('fördjupning nivå 2')) return 5;
  if (c.includes('fördjupning nivå 1') || c.includes('fördjupning')) return 4;
  if (c.includes('fortsättning nivå 2')) return 3;
  if (c.includes('fortsättning nivå 1') || c.includes('fortsättning')) return 2;
  if (c.includes('nivå 2')) return 2;
  if (c.includes('nivå 1')) return 1;

  // Gy11-kursnamn
  if (/\b5\b/.test(c)) return 5;
  if (/\b4\b/.test(c)) return 4;
  if (/\b3[bc]?\b/.test(c)) return 3;
  if (/\b2[abc]?\b/.test(c)) return 2;

  return 2;
}

export function getFormulasForTask(
  course?: string,
  topicLabel?: string,
  subtopic?: string
): {
  matchedSections: FormulaSection[];
  allCourseSections: FormulaSection[];
} {
  const level = detectCourseLevel(course);
  const allCourseSections = FORMULA_SECTIONS.filter(
    (sec) =>
      sec.minLevel <= level &&
      (sec.maxLevel === undefined || sec.maxLevel >= level)
  );

  const searchHaystack = `${topicLabel ?? ''} ${subtopic ?? ''}`.toLowerCase();

  const matched = allCourseSections.filter((sec) =>
    sec.keywords.some((kw) => searchHaystack.includes(kw))
  );

  return {
    matchedSections: matched.length > 0 ? matched : allCourseSections.slice(0, 2),
    allCourseSections,
  };
}