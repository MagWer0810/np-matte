import type { CourseName } from '../types';

export interface FormulaItem {
  name: string;
  formula: string;
  note?: string;
}

export interface FormulaSection {
  title: string;
  items: FormulaItem[];
}

export const FORMULA_BY_COURSE: Record<CourseName, FormulaSection[]> = {
  'Matematik – nivå 1b': [
    {
      title: 'Taluppfattning och aritmetik',
      items: [
        {
          name: 'Potenslagar',
          formula:
            '$$a^x \\cdot a^y = a^{x+y}, \\qquad \\dfrac{a^x}{a^y} = a^{x-y}$$\n$$(a^x)^y = a^{x \\cdot y}, \\qquad a^0 = 1 \\; (a \\neq 0)$$\n$$a^{-x} = \\dfrac{1}{a^x}, \\qquad a^{1/n} = \\sqrt[n]{a} \\; (a \\ge 0)$$',
        },
        {
          name: 'Procent och förändringsfaktor',
          formula:
            '$$\\text{Förändringsfaktor (FF)} = 1 + \\dfrac{p}{100}$$\n$$\\text{Ny nivå} = \\text{Gammal nivå} \\cdot \\text{FF}$$',
          note: 'Gäller vid ökning med $p\\,\\%$ (vid minskning används $1 - \\frac{p}{100}$). Vid upprepade förändringar multipliceras förändringsfaktorerna. Promille (‰) anger tusendelar och ppm anger miljondelar.',
        },
      ],
    },
    {
      title: 'Geometri och trigonometri',
      items: [
        {
          name: 'Pythagoras sats',
          formula: '$$a^2 + b^2 = c^2$$',
          note: 'Gäller i en rätvinklig triangel där $a$ och $b$ är kateter och $c$ är hypotenusan.',
        },
        {
          name: 'Trigonometri i rätvinklig triangel',
          formula:
            '$$\\sin v = \\dfrac{\\text{motstående katet}}{\\text{hypotenusan}}$$\n$$\\cos v = \\dfrac{\\text{närliggande katet}}{\\text{hypotenusan}}$$\n$$\\tan v = \\dfrac{\\text{motstående katet}}{\\text{närliggande katet}}$$',
        },
        {
          name: 'Area och volym',
          formula:
            '$$A_{\\text{triangel}} = \\dfrac{b \\cdot h}{2}, \\qquad O_{\\text{cirkel}} = 2\\pi r$$\n$$A_{\\text{cirkel}} = \\pi r^2, \\qquad V_{\\text{prisma/cylinder}} = B \\cdot h$$\n$$V_{\\text{pyramid/kon}} = \\dfrac{B \\cdot h}{3}, \\qquad V_{\\text{klot}} = \\dfrac{4\\pi r^3}{3}$$',
        },
      ],
    },
    {
      title: 'Samband och förändring',
      items: [
        {
          name: 'Räta linjens ekvation',
          formula:
            '$$y = kx + m$$\n$$k = \\dfrac{\\Delta y}{\\Delta x} = \\dfrac{y_2 - y_1}{x_2 - x_1}$$',
          note: '$k$ är riktningskoefficienten (lutningen) och $m$ är skärningen med $y$-axeln.',
        },
        {
          name: 'Exponential- och potensfunktioner',
          formula:
            '$$\\text{Exponentialfunktion: } y = C \\cdot a^x$$\n$$\\text{Potensfunktion: } y = C \\cdot x^a$$',
          note: 'I $y = C \\cdot a^x$ är $C$ startvärdet och $a$ förändringsfaktorn per tidsenhet.',
        },
      ],
    },
    {
      title: 'Sannolikhet och statistik',
      items: [
        {
          name: 'Klassisk sannolikhet & komplementhändelse',
          formula:
            '$$P(A) = \\dfrac{\\text{antal gynnsamma utfall}}{\\text{antal möjliga utfall}}$$\n$$P(\\text{inte } A) = 1 - P(A)$$',
        },
        {
          name: 'Multiplikationsprincipen (oberoende och beroende)',
          formula:
            '$$P(A \\text{ och } B) = P(A) \\cdot P(B) \\quad (\\text{oberoende})$$\n$$P(A \\text{ och } B) = P(A) \\cdot P(B \\mid A) \\quad (\\text{beroende})$$',
        },
      ],
    },
  ],

  'Matematik – nivå 1c': [
    {
      title: 'Taluppfattning och aritmetik',
      items: [
        {
          name: 'Potenslagar',
          formula:
            '$$a^x \\cdot a^y = a^{x+y}, \\qquad \\dfrac{a^x}{a^y} = a^{x-y}$$\n$$(a^x)^y = a^{x \\cdot y}, \\qquad a^0 = 1 \\; (a \\neq 0)$$\n$$a^{-x} = \\dfrac{1}{a^x}, \\qquad a^{1/n} = \\sqrt[n]{a} \\; (a \\ge 0)$$',
        },
        {
          name: 'Procent och förändringsfaktor',
          formula:
            '$$\\text{Förändringsfaktor (FF)} = 1 + \\dfrac{p}{100}$$\n$$\\text{Ny nivå} = \\text{Gammal nivå} \\cdot \\text{FF}$$',
          note: 'Gäller vid ökning med $p\\,\\%$ (vid minskning används $1 - \\frac{p}{100}$). Vid upprepade förändringar multipliceras förändringsfaktorerna.',
        },
      ],
    },
    {
      title: 'Geometri och trigonometri',
      items: [
        {
          name: 'Pythagoras sats',
          formula: '$$a^2 + b^2 = c^2$$',
          note: 'Gäller i en rätvinklig triangel där $a$ och $b$ är kateter och $c$ är hypotenusan.',
        },
        {
          name: 'Trigonometri i rätvinklig triangel',
          formula:
            '$$\\sin v = \\dfrac{\\text{motstående katet}}{\\text{hypotenusan}}$$\n$$\\cos v = \\dfrac{\\text{närliggande katet}}{\\text{hypotenusan}}$$\n$$\\tan v = \\dfrac{\\text{motstående katet}}{\\text{närliggande katet}}$$',
        },
        {
          name: 'Area och volym',
          formula:
            '$$A_{\\text{triangel}} = \\dfrac{b \\cdot h}{2}, \\qquad O_{\\text{cirkel}} = 2\\pi r$$\n$$A_{\\text{cirkel}} = \\pi r^2, \\qquad V_{\\text{prisma/cylinder}} = B \\cdot h$$\n$$V_{\\text{pyramid/kon}} = \\dfrac{B \\cdot h}{3}, \\qquad V_{\\text{klot}} = \\dfrac{4\\pi r^3}{3}$$',
        },
        {
          name: 'Vektorer i koordinatform',
          formula:
            '$$\\vec{v} = (v_x, v_y), \\quad |\\vec{v}| = \\sqrt{v_x^2 + v_y^2}$$\n$$\\vec{u} + \\vec{v} = (u_x + v_x, \\; u_y + v_y)$$\n$$k\\vec{v} = (kv_x, \\; kv_y)$$',
        },
      ],
    },
    {
      title: 'Samband och förändring',
      items: [
        {
          name: 'Räta linjens ekvation',
          formula:
            '$$y = kx + m$$\n$$k = \\dfrac{\\Delta y}{\\Delta x} = \\dfrac{y_2 - y_1}{x_2 - x_1}$$',
          note: '$k$ är riktningskoefficienten (lutningen) och $m$ är skärningen med $y$-axeln.',
        },
        {
          name: 'Exponential- och potensfunktioner',
          formula:
            '$$\\text{Exponentialfunktion: } y = C \\cdot a^x$$\n$$\\text{Potensfunktion: } y = C \\cdot x^a$$',
          note: 'I $y = C \\cdot a^x$ är $C$ startvärdet och $a$ förändringsfaktorn per tidsenhet.',
        },
      ],
    },
    {
      title: 'Sannolikhet och statistik',
      items: [
        {
          name: 'Klassisk sannolikhet & komplementhändelse',
          formula:
            '$$P(A) = \\dfrac{\\text{antal gynnsamma utfall}}{\\text{antal möjliga utfall}}$$\n$$P(\\text{inte } A) = 1 - P(A)$$',
        },
        {
          name: 'Multiplikationsprincipen (oberoende och beroende)',
          formula:
            '$$P(A \\text{ och } B) = P(A) \\cdot P(B) \\quad (\\text{oberoende})$$\n$$P(A \\text{ och } B) = P(A) \\cdot P(B \\mid A) \\quad (\\text{beroende})$$',
        },
      ],
    },
  ],

  'Matematik – nivå 2b': [
    {
      title: 'Algebra och andragradsekvationer',
      items: [
        {
          name: 'Kvadreringsreglerna och konjugatregeln',
          formula:
            '$$(a + b)^2 = a^2 + 2ab + b^2$$\n$$(a - b)^2 = a^2 - 2ab + b^2$$\n$$(a + b)(a - b) = a^2 - b^2$$',
        },
        {
          name: '$pq$-formeln',
          formula:
            '$$x^2 + px + q = 0$$\n$$x = -\\dfrac{p}{2} \\pm \\sqrt{\\left(\\dfrac{p}{2}\\right)^2 - q}$$',
          note: 'Ekvationen måste först skrivas på normalform med $1$ framför $x^2$.',
        },
        {
          name: 'Andragradsfunktionens symmetrilinje',
          formula:
            '$$f(x) = ax^2 + bx + c$$\n$$x_{\\text{sym}} = -\\dfrac{b}{2a}$$',
          note: 'På normalform $f(x) = x^2 + px + q$ ligger symmetrilinjen i $x = -\\dfrac{p}{2}$.',
        },
      ],
    },
    {
      title: 'Exponential- och logaritmfunktioner',
      items: [
        {
          name: 'Tiologaritmens definition',
          formula:
            '$$y = 10^x \\Leftrightarrow x = \\lg y \\quad (y > 0)$$\n$$10^{\\lg y} = y \\; (y > 0), \\qquad \\lg 10^x = x$$',
        },
        {
          name: 'Logaritmlagarna',
          formula:
            '$$\\lg(x \\cdot y) = \\lg x + \\lg y$$\n$$\\lg\\left(\\dfrac{x}{y}\\right) = \\lg x - \\lg y$$\n$$\\lg(x^p) = p \\cdot \\lg x$$',
          note: 'Gäller för alla positiva tal $x > 0$ och $y > 0$.',
        },
      ],
    },
    {
      title: 'Geometri och koordinatgeometri',
      items: [
        {
          name: 'Avstånds- och mittpunktsformeln',
          formula:
            '$$d = \\sqrt{(x_2 - x_1)^2 + (y_2 - y_1)^2}$$\n$$M = \\left(\\dfrac{x_1 + x_2}{2}, \\; \\dfrac{y_1 + y_2}{2}\\right)$$',
        },
        {
          name: 'Klassiska geometriska satser',
          formula:
            'Medelpunktsvinkeln $= 2 \\cdot$ randvinkeln på samma cirkelbåge.',
          note: 'Topptriangelsatsen och transversalsatsen gäller vid parallella linjer i trianglar.',
        },
      ],
    },
    {
      title: 'Statistik',
      items: [
        {
          name: 'Spridningsmått',
          formula:
            '$$\\text{Variationsbredd} = x_{\\text{störst}} - x_{\\text{minst}}$$\n$$\\text{Kvartilavstånd} = Q_3 - Q_1$$',
        },
        {
          name: 'Standardavvikelse (stickprov)',
          formula: '$$s = \\sqrt{\\dfrac{\\sum (x_i - \\bar{x})^2}{n - 1}}$$',
        },
        {
          name: 'Normalfördelning',
          formula:
            '$$\\mu \\pm \\sigma \\approx 68\\,\\%, \\qquad \\mu \\pm 2\\sigma \\approx 95\\,\\%$$\n$$\\mu \\pm 3\\sigma \\approx 99{,}7\\,\\%$$',
          note: 'Fördelningen är symmetrisk kring medelvärdet $\\mu$ med standardavvikelsen $\\sigma$.',
        },
      ],
    },
  ],

  'Matematik – nivå 2c': [
    {
      title: 'Algebra och andragradsekvationer',
      items: [
        {
          name: 'Kvadreringsreglerna och konjugatregeln',
          formula:
            '$$(a + b)^2 = a^2 + 2ab + b^2$$\n$$(a - b)^2 = a^2 - 2ab + b^2$$\n$$(a + b)(a - b) = a^2 - b^2$$',
        },
        {
          name: '$pq$-formeln',
          formula:
            '$$x^2 + px + q = 0$$\n$$x = -\\dfrac{p}{2} \\pm \\sqrt{\\left(\\dfrac{p}{2}\\right)^2 - q}$$',
          note: 'Ekvationen måste först skrivas på normalform med $1$ framför $x^2$.',
        },
        {
          name: 'Andragradsfunktionens symmetrilinje',
          formula:
            '$$f(x) = ax^2 + bx + c$$\n$$x_{\\text{sym}} = -\\dfrac{b}{2a}$$',
          note: 'På normalform $f(x) = x^2 + px + q$ ligger symmetrilinjen i $x = -\\dfrac{p}{2}$.',
        },
      ],
    },
    {
      title: 'Exponential- och logaritmfunktioner',
      items: [
        {
          name: 'Tiologaritmens definition',
          formula:
            '$$y = 10^x \\Leftrightarrow x = \\lg y \\quad (y > 0)$$\n$$10^{\\lg y} = y \\; (y > 0), \\qquad \\lg 10^x = x$$',
        },
        {
          name: 'Logaritmlagarna',
          formula:
            '$$\\lg(x \\cdot y) = \\lg x + \\lg y$$\n$$\\lg\\left(\\dfrac{x}{y}\\right) = \\lg x - \\lg y$$\n$$\\lg(x^p) = p \\cdot \\lg x$$',
          note: 'Gäller för alla positiva tal $x > 0$ och $y > 0$.',
        },
      ],
    },
    {
      title: 'Geometri och koordinatgeometri',
      items: [
        {
          name: 'Avstånds- och mittpunktsformeln',
          formula:
            '$$d = \\sqrt{(x_2 - x_1)^2 + (y_2 - y_1)^2}$$\n$$M = \\left(\\dfrac{x_1 + x_2}{2}, \\; \\dfrac{y_1 + y_2}{2}\\right)$$',
        },
        {
          name: 'Cirkelns ekvation',
          formula: '$$(x - x_0)^2 + (y - y_0)^2 = r^2$$',
          note: 'Cirkel med medelpunkt i $(x_0, y_0)$ och radien $r$.',
        },
        {
          name: 'Klassiska geometriska satser',
          formula:
            'Medelpunktsvinkeln $= 2 \\cdot$ randvinkeln på samma cirkelbåge.\n$$\\text{Kordasatsen: } a \\cdot b = c \\cdot d$$',
          note: 'Topptriangelsatsen och transversalsatsen gäller vid parallella linjer i trianglar.',
        },
      ],
    },
    {
      title: 'Statistik',
      items: [
        {
          name: 'Spridningsmått',
          formula:
            '$$\\text{Variationsbredd} = x_{\\text{störst}} - x_{\\text{minst}}$$\n$$\\text{Kvartilavstånd} = Q_3 - Q_1$$',
        },
        {
          name: 'Standardavvikelse (stickprov)',
          formula: '$$s = \\sqrt{\\dfrac{\\sum (x_i - \\bar{x})^2}{n - 1}}$$',
        },
        {
          name: 'Normalfördelning',
          formula:
            '$$\\mu \\pm \\sigma \\approx 68\\,\\%, \\qquad \\mu \\pm 2\\sigma \\approx 95\\,\\%$$\n$$\\mu \\pm 3\\sigma \\approx 99{,}7\\,\\%$$',
          note: 'Fördelningen är symmetrisk kring medelvärdet $\\mu$ med standardavvikelsen $\\sigma$.',
        },
      ],
    },
  ],

  'Matematik – fortsättning nivå 1b': [
    {
      title: 'Algebra och polynom',
      items: [
        {
          name: 'Kvadreringsreglerna och konjugatregeln',
          formula:
            '$$(a + b)^2 = a^2 + 2ab + b^2$$\n$$(a - b)^2 = a^2 - 2ab + b^2$$\n$$(a + b)(a - b) = a^2 - b^2$$',
        },
        {
          name: 'Kubikregler och kuber',
          formula:
            '$$(a + b)^3 = a^3 + 3a^2b + 3ab^2 + b^3$$\n$$(a - b)^3 = a^3 - 3a^2b + 3ab^2 - b^3$$\n$$a^3 + b^3 = (a + b)(a^2 - ab + b^2)$$\n$$a^3 - b^3 = (a - b)(a^2 + ab + b^2)$$',
        },
        {
          name: 'Rationella uttryck',
          formula:
            'Kvoten $\\dfrac{P(x)}{Q(x)}$ är ej definierad då $Q(x) = 0$.',
          note: 'Förkorta aldrig termer – faktorisera täljare och nämnare först.',
        },
      ],
    },
    {
      title: 'Gränsvärden och derivata',
      items: [
        {
          name: 'Ändringskvot och derivatans definition',
          formula:
            '$$f\'(a) = \\lim_{h \\to 0} \\dfrac{f(a + h) - f(a)}{h}$$\n$$f\'(a) = \\lim_{x \\to a} \\dfrac{f(x) - f(a)}{x - a}$$',
        },
        {
          name: 'Deriveringsregler',
          formula:
            '$$D(x^n) = n x^{n-1}$$\n$$D\\left(\\dfrac{1}{x}\\right) = -\\dfrac{1}{x^2}$$\n$$D(a^x) = a^x \\ln a \\quad (a > 0)$$\n$$D(e^x) = e^x$$\n$$D(e^{kx}) = k e^{kx}$$\n$$D(k \\cdot f(x)) = k \\cdot f\'(x)$$\n$$D(f(x) + g(x)) = f\'(x) + g\'(x)$$',
          note: 'För den naturliga logaritmen gäller $y = e^x \\Leftrightarrow x = \\ln y$ och $\\ln e = 1$.',
        },
      ],
    },
    {
      title: 'Integral och primitiv funktion',
      items: [
        {
          name: 'Integralkalkylens fundamentalsats',
          formula:
            '$$\\int_a^b f(x)\\,dx = [F(x)]_a^b = F(b) - F(a)$$',
          note: 'där $F\'(x) = f(x)$ är en primitiv funktion till $f(x)$.',
        },
        {
          name: 'Grundläggande primitiva funktioner',
          formula:
            '$$f(x) = k \\Rightarrow F(x) = kx + C$$\n$$f(x) = x^n \\Rightarrow F(x) = \\dfrac{x^{n+1}}{n+1} + C \\; (n \\neq -1)$$\n$$f(x) = a^x \\Rightarrow F(x) = \\dfrac{a^x}{\\ln a} + C \\; (a > 0, \\; a \\neq 1)$$\n$$f(x) = e^x \\Rightarrow F(x) = e^x + C$$\n$$f(x) = e^{kx} \\Rightarrow F(x) = \\dfrac{e^{kx}}{k} + C$$',
        },
        {
          name: 'Area mellan två kurvor',
          formula:
            '$$A = \\int_a^b (f(x) - g(x))\\,dx$$',
          note: 'Gäller då $f(x) \\ge g(x)$ i hela intervallet $[a, b]$.',
        },
      ],
    },
  ],

  'Matematik – fortsättning nivå 1c': [
    {
      title: 'Algebra och polynom',
      items: [
        {
          name: 'Kvadreringsreglerna och konjugatregeln',
          formula:
            '$$(a + b)^2 = a^2 + 2ab + b^2$$\n$$(a - b)^2 = a^2 - 2ab + b^2$$\n$$(a + b)(a - b) = a^2 - b^2$$',
        },
        {
          name: 'Kubikregler och kuber',
          formula:
            '$$(a + b)^3 = a^3 + 3a^2b + 3ab^2 + b^3$$\n$$(a - b)^3 = a^3 - 3a^2b + 3ab^2 - b^3$$\n$$a^3 + b^3 = (a + b)(a^2 - ab + b^2)$$\n$$a^3 - b^3 = (a - b)(a^2 + ab + b^2)$$',
        },
        {
          name: 'Rationella uttryck',
          formula:
            'Kvoten $\\dfrac{P(x)}{Q(x)}$ är ej definierad då $Q(x) = 0$.',
          note: 'Förkorta aldrig termer – faktorisera täljare och nämnare först.',
        },
      ],
    },
    {
      title: 'Trigonometri',
      items: [
        {
          name: 'Trigonometriska ettan & tangens',
          formula:
            '$$\\sin^2 v + \\cos^2 v = 1$$\n$$\\tan v = \\dfrac{\\sin v}{\\cos v}$$',
        },
        {
          name: 'Trigonometriska funktionsvärden',
          formula:
            '$$\\scriptsize\\begin{array}{|l|c|c|c|c|c|c|c|c|c|}\n\\hline\n\\text{Vinkel } v & 0^\\circ & 30^\\circ & 45^\\circ & 60^\\circ & 90^\\circ & 120^\\circ & 135^\\circ & 150^\\circ & 180^\\circ \\\\[3pt]\n\\hline\n\\sin v & 0 & \\tfrac{1}{2} & \\tfrac{1}{\\sqrt{2}} & \\tfrac{\\sqrt{3}}{2} & 1 & \\tfrac{\\sqrt{3}}{2} & \\tfrac{1}{\\sqrt{2}} & \\tfrac{1}{2} & 0 \\\\[5pt]\n\\hline\n\\cos v & 1 & \\tfrac{\\sqrt{3}}{2} & \\tfrac{1}{\\sqrt{2}} & \\tfrac{1}{2} & 0 & -\\tfrac{1}{2} & -\\tfrac{1}{\\sqrt{2}} & -\\tfrac{\\sqrt{3}}{2} & -1 \\\\[5pt]\n\\hline\n\\tan v & 0 & \\tfrac{1}{\\sqrt{3}} & 1 & \\sqrt{3} & \\text{Ej def.} & -\\sqrt{3} & -1 & -\\tfrac{1}{\\sqrt{3}} & 0 \\\\[5pt]\n\\hline\n\\end{array}$$',
        },
        {
          name: 'Areasatsen',
          formula: '$$T = \\dfrac{ab \\sin C}{2}$$',
          note: '$C$ är mellanliggande vinkel mellan sidorna $a$ och $b$.',
        },
        {
          name: 'Sinussatsen',
          formula: '$$\\dfrac{\\sin A}{a} = \\dfrac{\\sin B}{b} = \\dfrac{\\sin C}{c}$$',
        },
        {
          name: 'Cosinussatsen',
          formula: '$$a^2 = b^2 + c^2 - 2bc \\cos A$$',
        },
      ],
    },
    {
      title: 'Gränsvärden och derivata',
      items: [
        {
          name: 'Ändringskvot och derivatans definition',
          formula:
            '$$f\'(a) = \\lim_{h \\to 0} \\dfrac{f(a + h) - f(a)}{h}$$\n$$f\'(a) = \\lim_{x \\to a} \\dfrac{f(x) - f(a)}{x - a}$$',
        },
        {
          name: 'Deriveringsregler',
          formula:
            '$$D(x^n) = n x^{n-1}$$\n$$D\\left(\\dfrac{1}{x}\\right) = -\\dfrac{1}{x^2}$$\n$$D(a^x) = a^x \\ln a \\quad (a > 0)$$\n$$D(e^x) = e^x$$\n$$D(e^{kx}) = k e^{kx}$$\n$$D(k \\cdot f(x)) = k \\cdot f\'(x)$$\n$$D(f(x) + g(x)) = f\'(x) + g\'(x)$$',
          note: 'För den naturliga logaritmen gäller $y = e^x \\Leftrightarrow x = \\ln y$ och $\\ln e = 1$.',
        },
      ],
    },
    {
      title: 'Integral och primitiv funktion',
      items: [
        {
          name: 'Integralkalkylens fundamentalsats',
          formula:
            '$$\\int_a^b f(x)\\,dx = [F(x)]_a^b = F(b) - F(a)$$',
          note: 'där $F\'(x) = f(x)$ är en primitiv funktion till $f(x)$.',
        },
        {
          name: 'Grundläggande primitiva funktioner',
          formula:
            '$$f(x) = k \\Rightarrow F(x) = kx + C$$\n$$f(x) = x^n \\Rightarrow F(x) = \\dfrac{x^{n+1}}{n+1} + C \\; (n \\neq -1)$$\n$$f(x) = a^x \\Rightarrow F(x) = \\dfrac{a^x}{\\ln a} + C \\; (a > 0, \\; a \\neq 1)$$\n$$f(x) = e^x \\Rightarrow F(x) = e^x + C$$\n$$f(x) = e^{kx} \\Rightarrow F(x) = \\dfrac{e^{kx}}{k} + C$$',
        },
        {
          name: 'Area mellan två kurvor',
          formula:
            '$$A = \\int_a^b (f(x) - g(x))\\,dx$$',
          note: 'Gäller då $f(x) \\ge g(x)$ i hela intervallet $[a, b]$.',
        },
      ],
    },
  ],

  'Matematik – fortsättning nivå 2': [
    {
      title: 'Trigonometri',
      items: [
        {
          name: 'Trigonometriska ettan',
          formula: '$$\\sin^2 v + \\cos^2 v = 1$$',
        },
        {
          name: 'Tangens',
          formula: '$$\\tan v = \\dfrac{\\sin v}{\\cos v}, \\quad \\cos v \\neq 0$$',
        },
        {
          name: 'Trigonometriska funktionsvärden (exakta värden)',
          formula:
            '$$\\scriptsize\\begin{array}{|l|c|c|c|c|c|c|c|c|c|}\n\\hline\nv & 0^\\circ & 30^\\circ & 45^\\circ & 60^\\circ & 90^\\circ & 120^\\circ & 135^\\circ & 150^\\circ & 180^\\circ \\\\[3pt]\n\\text{rad} & 0 & \\tfrac{\\pi}{6} & \\tfrac{\\pi}{4} & \\tfrac{\\pi}{3} & \\tfrac{\\pi}{2} & \\tfrac{2\\pi}{3} & \\tfrac{3\\pi}{4} & \\tfrac{5\\pi}{6} & \\pi \\\\[5pt]\n\\hline\n\\sin v & 0 & \\tfrac{1}{2} & \\tfrac{1}{\\sqrt{2}} & \\tfrac{\\sqrt{3}}{2} & 1 & \\tfrac{\\sqrt{3}}{2} & \\tfrac{1}{\\sqrt{2}} & \\tfrac{1}{2} & 0 \\\\[5pt]\n\\hline\n\\cos v & 1 & \\tfrac{\\sqrt{3}}{2} & \\tfrac{1}{\\sqrt{2}} & \\tfrac{1}{2} & 0 & -\\tfrac{1}{2} & -\\tfrac{1}{\\sqrt{2}} & -\\tfrac{\\sqrt{3}}{2} & -1 \\\\[5pt]\n\\hline\n\\tan v & 0 & \\tfrac{1}{\\sqrt{3}} & 1 & \\sqrt{3} & \\text{Ej def.} & -\\sqrt{3} & -1 & -\\tfrac{1}{\\sqrt{3}} & 0 \\\\[5pt]\n\\hline\n\\end{array}$$',
        },
        {
          name: 'Additions- och subtraktionssatser',
          formula:
            '$$\\sin(u + v) = \\sin u \\cos v + \\cos u \\sin v$$\n$$\\sin(u - v) = \\sin u \\cos v - \\cos u \\sin v$$\n$$\\cos(u + v) = \\cos u \\cos v - \\sin u \\sin v$$\n$$\\cos(u - v) = \\cos u \\cos v + \\sin u \\sin v$$',
        },
        {
          name: 'Dubbla vinkeln',
          formula:
            '$$\\sin 2v = 2\\sin v \\cos v$$\n$$\\begin{aligned} \\cos 2v &= \\cos^2 v - \\sin^2 v \\\\ &= 2\\cos^2 v - 1 = 1 - 2\\sin^2 v \\end{aligned}$$',
        },
        {
          name: 'Omskrivning av $a\\sin x + b\\cos x$',
          formula:
            '$$a\\sin x + b\\cos x = C\\sin(x + v)$$\n$$C = \\sqrt{a^2 + b^2}, \\qquad \\tan v = \\dfrac{b}{a}$$',
          note: 'Vinkeln $v$ väljs i den kvadrant där punkten $(a, b)$ ligger.',
        },
      ],
    },
    {
      title: 'Derivata och deriveringsregler',
      items: [
        {
          name: 'Trigonometriska funktioner (vinkeln i radianer)',
          formula:
            '$$D(\\sin kx) = k\\cos kx$$\n$$D(\\cos kx) = -k\\sin kx$$\n$$D(\\tan x) = \\dfrac{1}{\\cos^2 x} = 1 + \\tan^2 x$$',
        },
        {
          name: 'Exponential- och logaritmfunktioner',
          formula:
            '$$D(e^{kx}) = k e^{kx}, \\qquad D(a^x) = a^x \\ln a$$\n$$D(\\ln x) = \\dfrac{1}{x} \\quad (x > 0)$$',
        },
        {
          name: 'Produktregeln',
          formula: '$$D(f(x) \\cdot g(x)) = f\'(x)g(x) + f(x)g\'(x)$$',
        },
        {
          name: 'Kvotregeln',
          formula: '$$D\\left(\\dfrac{f(x)}{g(x)}\\right) = \\dfrac{f\'(x)g(x) - f(x)g\'(x)}{(g(x))^2}$$',
        },
        {
          name: 'Kedjeregeln',
          formula: '$$D(f(g(x))) = f\'(g(x)) \\cdot g\'(x)$$',
        },
      ],
    },
    {
      title: 'Integraler & rotationsvolymer',
      items: [
        {
          name: 'Integralkalkylens fundamentalsats',
          formula: '$$\\int_a^b f(x)\\,dx = [F(x)]_a^b = F(b) - F(a)$$',
          note: 'där $F\'(x) = f(x)$ är en primitiv funktion till $f(x)$.',
        },
        {
          name: 'Vanliga primitiva funktioner',
          formula:
            '$$f(x) = x^n \\Rightarrow F(x) = \\dfrac{x^{n+1}}{n+1} \\quad (n \\neq -1)$$\n$$f(x) = \\dfrac{1}{x} \\Rightarrow F(x) = \\ln|x| \\quad (x \\neq 0)$$\n$$f(x) = e^{kx} \\Rightarrow F(x) = \\dfrac{e^{kx}}{k}$$\n$$f(x) = \\sin kx \\Rightarrow F(x) = -\\dfrac{\\cos kx}{k}$$\n$$f(x) = \\cos kx \\Rightarrow F(x) = \\dfrac{\\sin kx}{k}$$',
        },
        {
          name: 'Area mellan två kurvor',
          formula: '$$A = \\int_a^b (f(x) - g(x))\\,dx$$',
          note: 'Gäller då $f(x) \\ge g(x)$ i hela intervallet $[a, b]$.',
        },
        {
          name: 'Rotationsvolym kring $x$-axeln (skivmetoden)',
          formula: '$$V = \\pi \\int_a^b (f(x))^2\\,dx$$',
        },
      ],
    },
    {
      title: 'Komplexa tal & polynomekvationer',
      items: [
        {
          name: 'Faktorsatsen',
          formula:
            '$P(a) = 0 \\Leftrightarrow (x - a)$ är en faktor i polynomet $P(x)$.',
        },
        {
          name: 'Rektangulär form, konjugat och absolutbelopp',
          formula:
            '$$z = a + bi \\; (i^2 = -1), \\qquad \\bar{z} = a - bi$$\n$$|z| = \\sqrt{a^2 + b^2}, \\qquad z \\cdot \\bar{z} = |z|^2$$',
        },
        {
          name: 'Polär form',
          formula:
            '$$z = r(\\cos v + i\\sin v)$$\n$$r = |z|, \\qquad v = \\arg z$$',
        },
        {
          name: 'Multiplikation och division i polär form',
          formula:
            '$$z_1 \\cdot z_2 = r_1 r_2 (\\cos(v_1 + v_2) + i\\sin(v_1 + v_2))$$\n$$\\dfrac{z_1}{z_2} = \\dfrac{r_1}{r_2}(\\cos(v_1 - v_2) + i\\sin(v_1 - v_2))$$',
        },
        {
          name: 'de Moivres formel',
          formula: '$$(r(\\cos v + i\\sin v))^n = r^n(\\cos nv + i\\sin nv)$$',
        },
      ],
    },
  ],

  'Matematik – fördjupning': [
    {
      title: 'Talföljder, summor och bevisföring',
      items: [
        {
          name: 'Aritmetisk talföljd och summa',
          formula:
            '$$a_n = a_1 + (n - 1)d$$\n$$S_n = \\sum_{i=1}^{n} a_i = \\dfrac{n(a_1 + a_n)}{2}$$',
        },
        {
          name: 'Geometrisk talföljd och summa',
          formula:
            '$$a_n = a_1 \\cdot k^{n-1}$$\n$$S_n = \\sum_{i=1}^{n} a_1 k^{i-1} = \\dfrac{a_1(k^n - 1)}{k - 1} \\quad (k \\neq 1)$$',
        },
        {
          name: 'Matematisk induktion',
          formula:
            '1. **Bassteg:** Visa att påståendet $P(n_0)$ gäller.\n2. **Induktionssteg:** Anta att $P(p)$ gäller och visa att $P(p+1)$ följer.',
        },
      ],
    },
    {
      title: 'Talteori',
      items: [
        {
          name: 'Divisionsalgoritmen & Euklides algoritm',
          formula:
            '$$a = q \\cdot b + r, \\quad 0 \\le r < b$$\n$$\\text{sgd}(a, b) = \\text{sgd}(b, r) = ax + by$$',
          note: 'Likheten $\\text{sgd}(a, b) = ax + by$ för heltal $x, y$ kallas Bézouts identitet.',
        },
        {
          name: 'Kongruensräkning',
          formula:
            '$$a \\equiv b \\pmod m \\Leftrightarrow m \\mid (a - b)$$\n$$a + c \\equiv b + d \\pmod m$$\n$$a \\cdot c \\equiv b \\cdot d \\pmod m$$\n$$a^n \\equiv b^n \\pmod m$$',
          note: 'Gäller då $a \\equiv b \\pmod m$ och $c \\equiv d \\pmod m$.',
        },
        {
          name: 'Fermats lilla sats',
          formula: '$$a^{p-1} \\equiv 1 \\pmod p$$',
          note: 'Gäller då $p$ är ett primtal och $p \\nmid a$.',
        },
      ],
    },
    {
      title: 'Kombinatorik och mängdlära',
      items: [
        {
          name: 'Permutationer och kombinationer',
          formula:
            '$$P(n, k) = \\dfrac{n!}{(n - k)!}, \\qquad \\binom{n}{k} = \\dfrac{n!}{k!(n - k)!}$$',
        },
        {
          name: 'Binomialsatsen',
          formula:
            '$$(a + b)^n = \\sum_{k=0}^{n} \\binom{n}{k} a^{n-k} b^k$$',
        },
        {
          name: 'Inklusions-exklusionsprincipen',
          formula:
            '$$|A \\cup B| = |A| + |B| - |A \\cap B|$$\n$$|A \\cup B \\cup C| = |A| + |B| + |C|$$\n$$- |A \\cap B| - |A \\cap C| - |B \\cap C| + |A \\cap B \\cap C|$$',
        },
        {
          name: 'De Morgans lagar',
          formula:
            '$$\\overline{A \\cup B} = \\overline{A} \\cap \\overline{B}, \\qquad \\overline{A \\cap B} = \\overline{A} \\cup \\overline{B}$$',
        },
      ],
    },
    {
      title: 'Differentialekvationer',
      items: [
        {
          name: 'Första ordningens linjära differentialekvation',
          formula:
            '$$y\' + ay = 0 \\Rightarrow y = C e^{-ax}$$\n$$y\' + ay = b \\Rightarrow y = C e^{-ax} + \\dfrac{b}{a}$$',
          note: 'Gäller för konstanter $a \\neq 0$ och $b$.',
        },
        {
          name: 'Andra ordningens homogena differentialekvation',
          formula: '$$y\'\' + ay\' + by = 0$$',
          note: 'Karakteristisk ekvation $r^2 + ar + b = 0$ med rötter $r_1, r_2$.',
        },
      ],
    },
    {
      title: 'Fördjupad analys och linjär algebra',
      items: [
        {
          name: 'Maclaurinutvecklingar',
          formula:
            '$$e^x = 1 + x + \\dfrac{x^2}{2!} + \\dfrac{x^3}{3!} + \\dots$$\n$$\\sin x = x - \\dfrac{x^3}{3!} + \\dfrac{x^5}{5!} - \\dots$$\n$$\\cos x = 1 - \\dfrac{x^2}{2!} + \\dfrac{x^4}{4!} - \\dots$$',
        },
        {
          name: 'Skalärprodukt och vinkel mellan vektorer',
          formula:
            '$$\\vec{u} \\cdot \\vec{v} = u_1 v_1 + u_2 v_2 + u_3 v_3$$\n$$\\vec{u} \\cdot \\vec{v} = |\\vec{u}||\\vec{v}|\\cos v$$',
        },
        {
          name: 'Determinanten av en $2 \\times 2$-matris',
          formula:
            '$$\\det\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix} = ad - bc$$',
        },
      ],
    },
  ],
};

export const FORMULA_SECTIONS: FormulaSection[] =
  FORMULA_BY_COURSE['Matematik – fortsättning nivå 2'];

const TOPIC_TO_FORMULA_TITLES: Record<string, string[]> = {
  'Taluppfattning och aritmetik': ['Taluppfattning och aritmetik'],
  'Algebra och ekvationer': [
    'Algebra och andragradsekvationer',
    'Taluppfattning och aritmetik',
    'Samband och förändring',
  ],
  Geometri: ['Geometri och trigonometri'],
  'Samband och förändring': ['Samband och förändring'],
  'Sannolikhet och statistik': ['Sannolikhet och statistik'],
  'Andragradsfunktioner och andragradsekvationer': [
    'Algebra och andragradsekvationer',
  ],
  'Exponential- och logaritmfunktioner': [
    'Exponential- och logaritmfunktioner',
  ],
  'Geometri och koordinatgeometri': ['Geometri och koordinatgeometri'],
  Statistik: ['Statistik'],
  'Algebra och polynom': ['Algebra och polynom'],
  Trigonometri: ['Trigonometri'],
  'Gränsvärden och derivata': ['Gränsvärden och derivata'],
  'Derivatan och funktioner': ['Gränsvärden och derivata'],
  'Integral och primitiv funktion': ['Integral och primitiv funktion'],
  'Derivata och differentialekvationer': [
    'Derivata och deriveringsregler',
    'Differentialekvationer',
  ],
  'Integraler & rotationsvolymer': ['Integraler & rotationsvolymer'],
  'Komplexa tal & polynomekvationer': ['Komplexa tal & polynomekvationer'],
  'Bevisföring och logik': ['Talföljder, summor och bevisföring'],
  Talteori: ['Talteori'],
  'Kombinatorik och mängdlära': ['Kombinatorik och mängdlära'],
  'Talföljder och rekursion': ['Talföljder, summor och bevisföring'],
  'Fördjupad analys': ['Fördjupad analys och linjär algebra'],
};

const SUBTOPIC_ITEM_KEYWORDS: Record<string, string[]> = {
  'Potenser, rötter & tiopotenser': ['potens'],
  'Procent & förändringsfaktor': ['procent', 'förändringsfaktor'],
  'Procent, förändringsfaktor & lån': ['procent', 'förändringsfaktor'],
  'Trigonometri (sin, cos, tan)': ['trigonometri i rätvinklig'],
  Vektorer: ['vektor'],
  'Pythagoras sats, trianglar & area/volym': ['pythagoras', 'area och volym'],
  'Linjära funktioner & räta linjen': ['räta linjen'],
  'Exponential- & potensfunktioner': ['exponential- och potens'],
  'Sannolikhet i flera steg': ['multiplikationsprincipen', 'sannolikhet'],
  'Statistik & granskning': ['spridningsmått', 'standardavvikelse'],
  'Kvadrerings- & konjugatreglerna': ['kvadrering', 'konjugat'],
  'Andragradsekvationer & pq-formeln': ['pq'],
  'Andragradsfunktioner & grafer': ['symmetrilinje'],
  'Logaritmer & logaritmlagarna': ['logaritmlag', 'tiologaritm'],
  Exponentialekvationer: ['tiologaritm', 'logaritmlag'],
  'Cirkelns satser & likformighet': ['klassiska geometriska'],
  Koordinatgeometri: ['avstånds-', 'cirkelns ekvation'],
  'Normalfördelning & standardavvikelse': ['normalfördelning', 'standardavvikelse'],
  'Polynom & rationella uttryck': ['faktorsatsen', 'rationella'],
  'Polynomekvationer & faktorsatsen': ['faktorsatsen'],
  'Sinus-, cosinus- & areasatsen': [
    'sinussatsen',
    'cosinussatsen',
    'areasatsen',
    'trigonometriska funktionsvärden',
  ],
  'Enhetscirkeln & trigonometriska ekvationer': [
    'trigonometriska ettan',
    'tangens',
    'trigonometriska funktionsvärden',
    'exakta värden',
  ],
  'Trigonometriska formler & identiteter': [
    'additions-',
    'dubbla vinkeln',
    'omskrivning',
    'trigonometriska ettan',
    'trigonometriska funktionsvärden',
  ],
  'Gränsvärden & derivatans definition': ['ändringskvot', 'derivatans definition'],
  Deriveringsregler: [
    'deriveringsregler',
    'trigonometriska funktioner',
    'exponential- och logaritmfunktioner',
  ],
  'Produkt-, kvot- & kedjeregeln': ['produktregeln', 'kvotregeln', 'kedjeregeln'],
  Differentialekvationer: ['differentialekvation'],
  'Primitiva funktioner': ['primitiva funktioner'],
  'Bestämda integraler & areaberäkning': ['fundamentalsats', 'area mellan'],
  Rotationsvolymer: ['rotationsvolym'],
  'Rektangulär form & komplexa rötter': ['rektangulär form'],
  'Polär form & de Moivres formel': ['polär form', 'de moivre'],
  'Matematisk induktion': ['induktion'],
  Kongruensräkning: ['kongruens'],
  'Delbarhet, primtal & Euklides algoritm': ['divisionsalgoritmen', 'fermats'],
  'Permutationer, kombinationer & binomialsatsen': ['permutationer', 'binomialsatsen'],
  'Mängdlära & lådprincipen': ['inklusions', 'de morgans'],
  'Rekursiva talföljder & differensekvationer': ['aritmetisk', 'geometrisk'],
};

/**
 * Returnerar de formelbladsavsnitt som hör till en given kurs och uppgiftens ämnesområde/moment.
 */
export function findRelevantFormulaSections(
  course: CourseName,
  topic?: string,
  subtopic?: string
): FormulaSection[] {
  const sections = FORMULA_BY_COURSE[course] ?? [];
  if (!topic || sections.length === 0) return sections;

  const subLower = (subtopic ?? '').toLowerCase();
  if (subLower.includes('differentialekvation')) {
    const diffSections = sections.filter((s) =>
      s.title.toLowerCase().includes('differentialekvation')
    );
    if (diffSections.length > 0) return diffSections;
  }

  const mappedTitles = TOPIC_TO_FORMULA_TITLES[topic];
  if (mappedTitles && mappedTitles.length > 0) {
    const matched = sections.filter((s) => mappedTitles.includes(s.title));
    if (matched.length > 0) return matched;
  }

  const topicLower = topic.toLowerCase();
  const fuzzy = sections.filter(
    (s) =>
      s.title.toLowerCase().includes(topicLower) ||
      topicLower.includes(s.title.toLowerCase())
  );
  return fuzzy.length > 0 ? fuzzy : sections;
}

/**
 * Avgör om en enskild formel i formelbladet är extra relevant för uppgiftens moment.
 */
export function isFormulaItemRelevantToSubtopic(
  item: FormulaItem,
  subtopic?: string
): boolean {
  if (!subtopic) return false;
  const keywords = SUBTOPIC_ITEM_KEYWORDS[subtopic];
  if (!keywords || keywords.length === 0) return false;
  const nameLower = item.name.toLowerCase();
  return keywords.some((kw) => nameLower.includes(kw));
}