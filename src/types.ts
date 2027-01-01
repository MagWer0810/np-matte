export type CourseName =
  | 'Matematik – nivå 1b'
  | 'Matematik – nivå 1c'
  | 'Matematik – nivå 2b'
  | 'Matematik – nivå 2c'
  | 'Matematik – fortsättning nivå 1b'
  | 'Matematik – fortsättning nivå 1c'
  | 'Matematik – fortsättning nivå 2'
  | 'Matematik – fördjupning';

export const DEFAULT_COURSE: CourseName = 'Matematik – fortsättning nivå 2';

export interface CourseTopicInfo {
  title: string;
  desc: string;
}

export interface CourseDefinition {
  id: CourseName;
  shortTitle: string;
  badge: string;
  shortIdPrefix: string;
  hasNationalExam: boolean;
  description: string;
  topics: CourseTopicInfo[];
}

export const COURSE_CATALOG: CourseDefinition[] = [
  {
    id: 'Matematik – nivå 1b',
    shortTitle: 'Matematik 1b',
    badge: 'Nivå 1b',
    shortIdPrefix: 'Ma1b',
    hasNationalExam: true,
    description:
      'Taluppfattning, algebra, geometri, samband och förändring samt sannolikhet och statistik.',
    topics: [
      {
        title: 'Taluppfattning och aritmetik',
        desc: 'Reella tal, tiopotenser, prefix, avrundning, överslagsräkning, potenslagar samt beräkningar med digitala verktyg.',
      },
      {
        title: 'Algebra och ekvationer',
        desc: 'Algebraiska uttryck, formler, linjära ekvationer, linjära olikheter samt enklare potensekvationer.',
      },
      {
        title: 'Geometri',
        desc: 'Skala, likformighet, area och volym, Pythagoras sats samt grundläggande bevis.',
      },
      {
        title: 'Samband och förändring',
        desc: 'Procent, promille, ppm, förändringsfaktor, ränta och amortering samt linjära, potens- och exponentialfunktioner.',
      },
      {
        title: 'Sannolikhet och statistik',
        desc: 'Beroende och oberoende händelser, slumpförsök i flera steg samt granskning av statistiska metoder.',
      },
    ],
  },
  {
    id: 'Matematik – nivå 1c',
    shortTitle: 'Matematik 1c',
    badge: 'Nivå 1c',
    shortIdPrefix: 'Ma1c',
    hasNationalExam: true,
    description:
      'Taluppfattning, algebra, geometri med trigonometri och vektorer, samband och förändring samt sannolikhet och statistik.',
    topics: [
      {
        title: 'Taluppfattning och aritmetik',
        desc: 'Primtal, delbarhet, potenser med reella exponenter samt beräkningar med digitala verktyg.',
      },
      {
        title: 'Algebra och ekvationer',
        desc: 'Algebraiska uttryck, linjära ekvationer, linjära olikheter samt potensekvationer.',
      },
      {
        title: 'Geometri',
        desc: 'Trigonometri i rätvinkliga trianglar (sin, cos, tan), vektorer, Pythagoras sats samt logik och bevis.',
      },
      {
        title: 'Samband och förändring',
        desc: 'Procent, promille, ppm, förändringsfaktor, ränta och amortering samt linjära, potens- och exponentialfunktioner.',
      },
      {
        title: 'Sannolikhet och statistik',
        desc: 'Beroende och oberoende händelser, slumpförsök i flera steg samt granskning av statistiska metoder.',
      },
    ],
  },
  {
    id: 'Matematik – nivå 2b',
    shortTitle: 'Matematik 2b',
    badge: 'Nivå 2b',
    shortIdPrefix: 'Ma2b',
    hasNationalExam: true,
    description:
      'Ekvationssystem, andragradsfunktioner, logaritmer, klassisk geometri, koordinatgeometri samt normalfördelning och regression.',
    topics: [
      {
        title: 'Algebra och ekvationer',
        desc: 'Linjära ekvationssystem samt konjugat- och kvadreringsreglerna.',
      },
      {
        title: 'Andragradsfunktioner och andragradsekvationer',
        desc: 'Pq-formeln, nollställen, symmetrilinje, extrempunkter och andragradsmodeller.',
      },
      {
        title: 'Exponential- och logaritmfunktioner',
        desc: 'Tiologaritmer, logaritmlagarna och exponentialekvationer.',
      },
      {
        title: 'Geometri och koordinatgeometri',
        desc: 'Likformighet, klassiska satser (t.ex. topptriangel-, transversal- och randvinkelsatsen) samt avstånds- och mittpunktsformeln.',
      },
      {
        title: 'Statistik',
        desc: 'Läges- och spridningsmått, standardavvikelse, normalfördelning och linjär regression.',
      },
    ],
  },
  {
    id: 'Matematik – nivå 2c',
    shortTitle: 'Matematik 2c',
    badge: 'Nivå 2c',
    shortIdPrefix: 'Ma2c',
    hasNationalExam: true,
    description:
      'Ekvationssystem, andragradsfunktioner, logaritmer, klassisk geometri samt normalfördelning och regression.',
    topics: [
      {
        title: 'Algebra och ekvationer',
        desc: 'Linjära ekvationssystem, konjugat- och kvadreringsreglerna samt rotekvationer.',
      },
      {
        title: 'Andragradsfunktioner och andragradsekvationer',
        desc: 'Pq-formeln, komplexa rötter, nollställen, extrempunkter och andragradsmodeller.',
      },
      {
        title: 'Exponential- och logaritmfunktioner',
        desc: 'Tiologaritmer, logaritmlagarna och exponentialekvationer.',
      },
      {
        title: 'Geometri och koordinatgeometri',
        desc: 'Randvinkelsatsen, kordasatsen, klassiska satser och avstånds-/mittpunktsformeln.',
      },
      {
        title: 'Statistik',
        desc: 'Normalfördelning, standardavvikelse och linjär regression.',
      },
    ],
  },
  {
    id: 'Matematik – fortsättning nivå 1b',
    shortTitle: 'Fortsättning 1b',
    badge: 'Forts. 1b',
    shortIdPrefix: 'MaF1b',
    hasNationalExam: true,
    description:
      'Polynom, rationella uttryck, gränsvärden, derivata, funktionsundersökning och integraler.',
    topics: [
      {
        title: 'Algebra och polynom',
        desc: 'Polynom, faktorisering och rationella uttryck.',
      },
      {
        title: 'Gränsvärden och derivata',
        desc: 'Ändringskvot, derivatans definition, kontinuitet och deriveringsregler.',
      },
      {
        title: 'Derivatan och funktioner',
        desc: 'Extrempunkter, teckenstudium, andraderivatan, grafkonstruktion och optimering.',
      },
      {
        title: 'Integral och primitiv funktion',
        desc: 'Primitiva funktioner, bestämda integraler, grafiska metoder samt areaberäkningar.',
      },
    ],
  },
  {
    id: 'Matematik – fortsättning nivå 1c',
    shortTitle: 'Fortsättning 1c',
    badge: 'Forts. 1c',
    shortIdPrefix: 'MaF1c',
    hasNationalExam: true,
    description:
      'Polynom, trigonometri i godtyckliga trianglar, gränsvärden, derivata och integraler.',
    topics: [
      {
        title: 'Algebra och polynom',
        desc: 'Polynom, rationella uttryck, absolutbelopp och algebrans fundamentalsats.',
      },
      {
        title: 'Trigonometri',
        desc: 'Enhetscirkeln, sinussatsen, cosinussatsen, areasatsen och trigonometriska ekvationer.',
      },
      {
        title: 'Gränsvärden och derivata',
        desc: 'Ändringskvot, derivatans definition, kontinuitet och deriveringsregler.',
      },
      {
        title: 'Derivatan och funktioner',
        desc: 'Extrempunkter, teckenstudium, andraderivatan, grafkonstruktion och optimering.',
      },
      {
        title: 'Integral och primitiv funktion',
        desc: 'Primitiva funktioner, bestämda integraler, grafiska metoder samt areaberäkningar.',
      },
    ],
  },
  {
    id: 'Matematik – fortsättning nivå 2',
    shortTitle: 'Fortsättning 2',
    badge: 'Forts. 2',
    shortIdPrefix: 'MaF2',
    hasNationalExam: true,
    description:
      'Trigonometriska funktioner, deriveringsregler, differentialekvationer, integraler, rotationsvolymer och komplexa tal.',
    topics: [
      {
        title: 'Trigonometri',
        desc: 'Enhetscirkeln, trigonometriska ekvationer, additions- och dubbla vinkeln samt grafer.',
      },
      {
        title: 'Derivata och differentialekvationer',
        desc: 'Deriveringsregler, kedjeregeln, produkt- och kvotregeln.',
      },
      {
        title: 'Integraler & rotationsvolymer',
        desc: 'Areaberäkningar mellan kurvor, generaliserade integraler och rotationskroppar.',
      },
      {
        title: 'Komplexa tal & polynomekvationer',
        desc: 'Rektangulär och polär form, de Moivres formel, komplexa rötter och faktorsatsen.',
      },
    ],
  },
  {
    id: 'Matematik – fördjupning',
    shortTitle: 'Fördjupning',
    badge: 'Fördjupning',
    shortIdPrefix: 'MaFd',
    hasNationalExam: false,
    description:
      'Differentialekvationer av första och andra ordningen, bevisföring, talteori, kombinatorik, rekursion och fördjupad analys.',
    topics: [
      {
        title: 'Differentialekvationer',
        desc: 'Begrepp, uppställning, tolkning och verifiering, linjära differentialekvationer av första och andra ordningen för hand samt digitala metoder.',
      },
      {
        title: 'Bevisföring och logik',
        desc: 'Direkt bevis, indirekt bevis, motsägelsebevis och matematisk induktion.',
      },
      {
        title: 'Talteori',
        desc: 'Talbaser, delbarhet, primtal, Euklides algoritm, diofantiska ekvationer och kongruensräkning.',
      },
      {
        title: 'Kombinatorik och mängdlära',
        desc: 'Permutationer, kombinationer, binomialsatsen, lådprincipen och mängdoperationer.',
      },
      {
        title: 'Talföljder och rekursion',
        desc: 'Rekursiva talföljder, differensekvationer och tillämpningar.',
      },
      {
        title: 'Fördjupad analys',
        desc: 'Fördjupade problem med derivata och integraler, matematisk modellering, programmering och matematikens historia.',
      },
    ],
  },
];

export type ExamPart = 'Delprov A' | 'Delprov B' | 'Delprov C';

export const EXAM_PARTS: ExamPart[] = ['Delprov A', 'Delprov B', 'Delprov C'];

export type TopicArea = string;

export type GradeLevel = 'E' | 'C' | 'A';

export type TaskCategory = 'Standard' | 'Problemlösning' | 'Förståelse' | 'Resonemang';

export interface PointsBreakdown {
  e: number;
  c: number;
  a: number;
}

export interface MathTask {
  id: string;
  course?: CourseName;
  extraCourses?: CourseName[];
  part: ExamPart;
  topic: TopicArea;
  subtopic?: string;
  level: GradeLevel;
  category: TaskCategory;
  prompt: string;
  hint?: string;
  shortAnswer: string;
  solution: string;
  grading: string;
  points: PointsBreakdown;
  calculatorAllowed?: boolean;
  isExamOnly?: boolean;
  source?: 'builtin' | 'supabase' | 'local';
  createdAt?: string;
}

export function getTopicDisplayLabel(
  course: CourseName | undefined,
  topicTitle: string
): string {
  if (course === 'Matematik – nivå 1c' && topicTitle === 'Geometri') {
    return 'Geometri (trigonometri & vektorer)';
  }
  return topicTitle;
}

export function normalizeExamPart(raw?: string): ExamPart {
  const cleaned = (raw ?? '').trim().toLowerCase();
  if (cleaned === 'delprov a' || cleaned === 'del a') {
    return 'Delprov A';
  }
  if (cleaned === 'delprov c' || cleaned === 'del c') {
    return 'Delprov C';
  }
  if (
    cleaned === 'delprov b' ||
    cleaned === 'del b' ||
    cleaned === 'delprov d' ||
    cleaned === 'del d'
  ) {
    return 'Delprov B';
  }
  return 'Delprov A';
}

export function isCalculatorAllowed(
  task: Pick<MathTask, 'part' | 'calculatorAllowed'>
): boolean {
  if (typeof task.calculatorAllowed === 'boolean') {
    return task.calculatorAllowed;
  }
  const normalized = normalizeExamPart(task.part);
  return normalized === 'Delprov B' || normalized === 'Delprov C';
}

export function taskMatchesCourse(
  task: Pick<MathTask, 'course' | 'extraCourses'>,
  course: CourseName
): boolean {
  return (
    task.course === course ||
    (Array.isArray(task.extraCourses) && task.extraCourses.includes(course))
  );
}
export function getCourseShortIdPrefix(course?: CourseName): string | null {
  if (!course) return null;
  return COURSE_CATALOG.find((c) => c.id === course)?.shortIdPrefix ?? null;
}