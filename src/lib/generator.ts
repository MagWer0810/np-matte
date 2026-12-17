import {
  COURSE_CATALOG,
  DEFAULT_COURSE,
  isCalculatorAllowed,
  type CourseName,
  type ExamPart,
  type GradeLevel,
  type MathTask,
  type TaskCategory,
  type TopicArea,
} from '../types';

export interface TaskTemplate {
  id: string;
  course: CourseName;
  part: ExamPart;
  topic: TopicArea;
  level: GradeLevel;
  category: TaskCategory;
  generate: () => MathTask;
}

const COURSE_1C: CourseName = 'Matematik – nivå 1c';
const COURSE_2C: CourseName = 'Matematik – nivå 2c';
const COURSE_3C: CourseName = 'Matematik – fortsättning nivå 1c';
const COURSE_4: CourseName = DEFAULT_COURSE;
const COURSE_5: CourseName = 'Matematik – fördjupning';

function resolveCourseTopic(
  courseId: CourseName,
  keyword: string,
  fallback: string
): TopicArea {
  const topics = COURSE_CATALOG.find((c) => c.id === courseId)?.topics ?? [];
  const found = topics.find((t) =>
    t.title.toLowerCase().includes(keyword.toLowerCase())
  );
  return (found?.title ?? fallback) as TopicArea;
}

const T1_ALG = resolveCourseTopic(
  COURSE_1C,
  'algebra',
  'Taluppfattning, aritmetik och algebra'
);
const T1_GEO = resolveCourseTopic(COURSE_1C, 'geometri', 'Geometri');
const T1_FUN = resolveCourseTopic(
  COURSE_1C,
  'samband',
  'Samband och förändring'
);
const T1_STAT = resolveCourseTopic(
  COURSE_1C,
  'sannolikhet',
  'Sannolikhet och statistik'
);

const T2_ALG = resolveCourseTopic(COURSE_2C, 'algebra', 'Algebra');
const T2_FUN = resolveCourseTopic(COURSE_2C, 'funktion', 'Funktioner');
const T2_GEO = resolveCourseTopic(COURSE_2C, 'geometri', 'Geometri');
const T2_STAT = resolveCourseTopic(COURSE_2C, 'statistik', 'Statistik');

const T3_ALG = resolveCourseTopic(COURSE_3C, 'algebra', 'Algebra och polynom');
const T3_TRIG = resolveCourseTopic(COURSE_3C, 'trigonometri', 'Trigonometri');
const T3_DER = resolveCourseTopic(COURSE_3C, 'derivata', 'Derivata');
const T3_INT = resolveCourseTopic(COURSE_3C, 'integral', 'Integraler');

const T5_DISK = resolveCourseTopic(COURSE_5, 'diskret', 'Diskret matematik');
const T5_SEQ = resolveCourseTopic(
  COURSE_5,
  'talföljd',
  'Talföljder och induktion'
);
const T5_DE = resolveCourseTopic(
  COURSE_5,
  'differential',
  'Differentialekvationer'
);

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export const TASK_TEMPLATES: TaskTemplate[] = [
  // =========================================================================
  // MATEMATIK – NIVÅ 1c (12 mallar)
  // =========================================================================
  {
    id: 'ma1c-alg-e-1',
    course: COURSE_1C,
    part: 'Delprov A',
    topic: T1_ALG,
    level: 'E',
    category: 'Standard',
    generate() {
      const a = pick([2, 3, 5]);
      const m = pick([4, 5, 6]);
      const n = pick([2, 3]);
      const k = pick([2, 3]);
      const exp = m + n - k;
      return {
        id: uid('ma1c-alg-e-1'),
        course: COURSE_1C,
        part: 'Delprov A',
        topic: T1_ALG,
        level: 'E',
        category: 'Standard',
        prompt: `Förenkla uttrycket $$\\dfrac{${a}^${m} \\cdot ${a}^${n}}{${a}^${k}}$$ och svara i potensform.`,
        shortAnswer: `$${a}^${exp}$`,
        solution: `Med potenslagarna $a^x \\cdot a^y = a^{x+y}$ och $\\dfrac{a^x}{a^y} = a^{x-y}$ får vi:\n$$\\dfrac{${a}^${m} \\cdot ${a}^${n}}{${a}^${k}} = \\dfrac{${a}^{${m + n}}}{${a}^${k}} = ${a}^{${m + n} - ${k}} = ${a}^${exp}.$$`,
        grading:
          'E: Tillämpar potenslag för multiplikation eller division (+1 E).\nE: Slutför förenklingen korrekt i potensform (+1 E).',
        points: { e: 2, c: 0, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma1c-alg-e-2',
    course: COURSE_1C,
    part: 'Delprov A',
    topic: T1_ALG,
    level: 'E',
    category: 'Standard',
    generate() {
      const a = pick([3, 4, 5]);
      const b = pick([2, 3, 4]);
      const c = pick([1, 2]);
      const xVal = pick([2, 3, 4, 5]);
      const rhs = a * (xVal + b) - c * xVal;
      return {
        id: uid('ma1c-alg-e-2'),
        course: COURSE_1C,
        part: 'Delprov A',
        topic: T1_ALG,
        level: 'E',
        category: 'Standard',
        prompt: `Lös ekvationen $${a}(x + ${b}) - ${c}x = ${rhs}$.`,
        shortAnswer: `$x = ${xVal}$`,
        solution: `Multiplicera in i parentesen och förenkla:\n$$${a}x + ${a * b} - ${c}x = ${rhs}$$\n$$${a - c}x + ${a * b} = ${rhs}$$\n$$${a - c}x = ${rhs - a * b} \\Rightarrow x = ${xVal}.$$`,
        grading:
          'E: Multiplicerar in i parentesen korrekt (+1 E).\nE: Löser ekvationen fullständigt (+1 E).',
        points: { e: 2, c: 0, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma1c-alg-c-1',
    course: COURSE_1C,
    part: 'Delprov B',
    topic: T1_ALG,
    level: 'C',
    category: 'Problemlösning',
    generate() {
      const scenario = pick([
        { start: 1200, inc: 20, dec: 20 },
        { start: 1500, inc: 20, dec: 10 },
        { start: 2000, inc: 25, dec: 20 },
        { start: 2400, inc: 10, dec: 10 },
      ]);
      const f1 = 1 + scenario.inc / 100;
      const f2 = 1 - scenario.dec / 100;
      const endPrice = Math.round(scenario.start * f1 * f2);
      const netPct = Math.round((f1 * f2 - 1) * 1000) / 10;
      const netText =
        netPct === 0
          ? 'oförändrat ($0\\,\\%$)'
          : netPct > 0
            ? `en ökning med $${String(netPct).replace('.', ',')}\\,\\%$`
            : `en minskning med $${String(Math.abs(netPct)).replace('.', ',')}\\,\\%$`;
      return {
        id: uid('ma1c-alg-c-1'),
        course: COURSE_1C,
        part: 'Delprov B',
        topic: T1_ALG,
        level: 'C',
        category: 'Problemlösning',
        prompt: `En jacka kostar från början $${scenario.start}$ kr. Först höjs priset med $${scenario.inc}\\,\\%$ och därefter sänks det nya priset med $${scenario.dec}\\,\\%$. Beräkna det slutliga priset och ange den totala procentuella prisförändringen.`,
        shortAnswer: `$${endPrice}$ kr (${netText})`,
        solution: `Den sammanlagda förändringsfaktorn blir $${String(f1).replace('.', ',')} \\cdot ${String(f2).replace('.', ',')} = ${String(Math.round(f1 * f2 * 100) / 100).replace('.', ',')}$.\nSlutpriset blir $${scenario.start} \\cdot ${String(Math.round(f1 * f2 * 100) / 100).replace('.', ',')} = ${endPrice}$ kr, vilket motsvarar ${netText}.`,
        grading:
          'E: Beräknar det nya priset efter båda förändringarna (+1 E).\nC: Anger den sammanlagda procentuella förändringen korrekt (+2 C).',
        points: { e: 1, c: 2, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma1c-alg-a-1',
    course: COURSE_1C,
    part: 'Delprov A',
    topic: T1_ALG,
    level: 'A',
    category: 'Resonemang',
    generate() {
      const k = pick([3, 5, 7]);
      const half = (k - 1) / 2;
      return {
        id: uid('ma1c-alg-a-1'),
        course: COURSE_1C,
        part: 'Delprov A',
        topic: T1_ALG,
        level: 'A',
        category: 'Resonemang',
        prompt: `Visa algebraiskt att summan av $${k}$ på varandra följande heltal alltid är delbar med $${k}$.`,
        shortAnswer: `Summan kan skrivas som $${k}n$ där $n$ är ett heltal`,
        solution: `Låt det mittersta heltalet vara $n$. De $${k}$ på varandra följande heltalen kan då skrivas från $n - ${half}$ till $n + ${half}$.\nNär vi adderar talen tar termerna $-${half}$ och $+${half}$ (samt övriga symmetriska termer) ut varandra:\n$$\\text{Summa} = ${k}n.$$\nEftersom $n$ är ett heltal innehåller produkten $${k}n$ faktorn $${k}$, vilket visar att summan alltid är delbar med $${k}$.`,
        grading:
          'C: Tecknar ett generellt algebraiskt uttryck för de efterföljande heltalen (+1 C).\nA: Förenklar summan till produkten kn och drar en fullständig slutsats om delbarhet (+2 A).',
        points: { e: 0, c: 1, a: 2 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma1c-geo-e-1',
    course: COURSE_1C,
    part: 'Delprov A',
    topic: T1_GEO,
    level: 'E',
    category: 'Standard',
    generate() {
      const b1 = pick([4, 6, 8]);
      const s1 = pick([4, 6, 10]);
      const factor = pick([1.5, 2, 2.5]);
      const b2 = b1 * factor;
      const x = s1 * factor;
      return {
        id: uid('ma1c-geo-e-1'),
        course: COURSE_1C,
        part: 'Delprov A',
        topic: T1_GEO,
        level: 'E',
        category: 'Standard',
        prompt: `Två trianglar är likformiga. Den mindre triangeln har basen $${b1}$ cm och en sida med längden $${s1}$ cm. Den större triangelns motsvarande bas är $${b2}$ cm. Beräkna längden $x$ av den motsvarande sidan i den större triangeln.`,
        shortAnswer: `$x = ${x}$ cm`,
        solution: `Likformighet ger förhållandet:\n$$\\dfrac{x}{${s1}} = \\dfrac{${b2}}{${b1}} = ${String(factor).replace('.', ',')} \\Rightarrow x = ${s1} \\cdot ${String(factor).replace('.', ',')} = ${x}\\text{ cm}.$$`,
        grading:
          'E: Ställer upp ett korrekt likformighetsförhållande (+1 E).\nE: Beräknar sidlängden x korrekt (+1 E).',
        points: { e: 2, c: 0, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma1c-geo-c-1',
    course: COURSE_1C,
    part: 'Delprov B',
    topic: T1_GEO,
    level: 'C',
    category: 'Problemlösning',
    generate() {
      const v = pick([28, 32, 36, 42]);
      const hyp = pick([12, 15, 18, 20]);
      const ans = (hyp * Math.sin((v * Math.PI) / 180))
        .toFixed(1)
        .replace('.', ',');
      return {
        id: uid('ma1c-geo-c-1'),
        course: COURSE_1C,
        part: 'Delprov B',
        topic: T1_GEO,
        level: 'C',
        category: 'Problemlösning',
        prompt: `En stege som är $${hyp}$ m lång lutas mot en lodrät husvägg så att vinkeln mellan stegen och den horisontella marken är $${v}^\\circ$. Hur högt upp på väggen når stegen? Svara med en decimal.`,
        shortAnswer: `$${ans}$ m`,
        solution: `Väggen, marken och stegen bildar en rätvinklig triangel med hypotenusan $${hyp}$ m och motstående katet $h$ till vinkeln $${v}^\\circ$:\n$$\\sin(${v}^\\circ) = \\dfrac{h}{${hyp}} \\Rightarrow h = ${hyp} \\cdot \\sin(${v}^\\circ) \\approx ${ans}\\text{ m}.$$`,
        grading:
          'E: Väljer korrekt trigonometriskt samband med sinus (+1 E).\nC: Beräknar höjden korrekt med rätt avrundning (+1 C).',
        points: { e: 1, c: 1, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma1c-geo-a-1',
    course: COURSE_1C,
    part: 'Delprov A',
    topic: T1_GEO,
    level: 'A',
    category: 'Problemlösning',
    generate() {
      const p = pick([36, 48, 60]);
      const w = p / 6;
      const l = 2 * w;
      const areaOrig = w * l;
      return {
        id: uid('ma1c-geo-a-1'),
        course: COURSE_1C,
        part: 'Delprov A',
        topic: T1_GEO,
        level: 'A',
        category: 'Problemlösning',
        prompt: `En rektangel har omkretsen $${p}$ cm och dess långsida är dubbelt så lång som kortsidan.\na) Beräkna rektangelns area.\nb) Hur många procent förändras rektangelns area om långsidan minskas med $20\\,\\%$ samtidigt som kortsidan ökas med $20\\,\\%$? Motivera.`,
        shortAnswer: `a) $${areaOrig}\\text{ cm}^2$  b) Arean minskar med $4\\,\\%$`,
        solution: `a) Låt kortsidan vara $x$ cm. Då är långsidan $2x$ cm och omkretsen $2(x + 2x) = 6x = ${p} \\Rightarrow x = ${w}$ cm. Långsidan är $${l}$ cm och arean blir $A = ${w} \\cdot ${l} = ${areaOrig}\\text{ cm}^2$.\nb) Den nya arean har förändringsfaktorn $0{,}80 \\cdot 1{,}20 = 0{,}96$, vilket innebär att arean minskar med $4\\,\\%$ (den nya arean blir $${(areaOrig * 0.96).toFixed(2).replace('.', ',')}\\text{ cm}^2$).`,
        grading:
          'E: Bestämmer rektangelns sidor och area i a) (+1 E).\nC: Beräknar den nya arean efter procentförändringarna (+1 C).\nA: Anger och motiverar den procentuella minskningen på 4 % korrekt (+2 A).',
        points: { e: 1, c: 1, a: 2 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma1c-fun-e-1',
    course: COURSE_1C,
    part: 'Delprov A',
    topic: T1_FUN,
    level: 'E',
    category: 'Standard',
    generate() {
      const k = pick([2, 3, -2, -3]);
      const m = pick([-4, 1, 3, 5]);
      const x2 = pick([2, 3, 4]);
      const y2 = k * x2 + m;
      const mStr = m >= 0 ? `+ ${m}` : `- ${Math.abs(m)}`;
      return {
        id: uid('ma1c-fun-e-1'),
        course: COURSE_1C,
        part: 'Delprov A',
        topic: T1_FUN,
        level: 'E',
        category: 'Standard',
        prompt: `Bestäm ekvationen på formen $y = kx + m$ för den räta linje som går genom punkterna $(0, ${m})$ och $(${x2}, ${y2})$.`,
        shortAnswer: `$y = ${k}x ${mStr}$`,
        solution: `Skärningen med $y$-axeln ger direkt $m = ${m}$.\nRiktningskoefficienten blir:\n$$k = \\dfrac{${y2} - (${m})}{${x2} - 0} = \\dfrac{${y2 - m}}{${x2}} = ${k}.$$\nLinjens ekvation är alltså $y = ${k}x ${mStr}$.`,
        grading:
          'E: Beräknar riktningskoefficienten k korrekt (+1 E).\nE: Ställer upp hela linjens ekvation med rätt m-värde (+1 E).',
        points: { e: 2, c: 0, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma1c-fun-c-1',
    course: COURSE_1C,
    part: 'Delprov B',
    topic: T1_FUN,
    level: 'C',
    category: 'Problemlösning',
    generate() {
      const v0 = pick([180000, 220000, 260000]);
      const pct = pick([12, 15, 18]);
      const years = pick([3, 4, 5]);
      const base = 1 - pct / 100;
      const vEnd = Math.round(v0 * Math.pow(base, years));
      return {
        id: uid('ma1c-fun-c-1'),
        course: COURSE_1C,
        part: 'Delprov B',
        topic: T1_FUN,
        level: 'C',
        category: 'Problemlösning',
        prompt: `En bil köps för $${v0}$ kr och minskar därefter i värde med $${pct}\\,\\%$ per år.\na) Ställ upp en exponentialfunktion $V(t)$ som beskriver bilens värde efter $t$ år.\nb) Beräkna bilens värde efter $${years}$ år. Svara avrundat till närmaste hundratal kronor.`,
        shortAnswer: `a) $V(t) = ${v0} \\cdot ${String(base).replace('.', ',')}^t$  b) $${Math.round(vEnd / 100) * 100}$ kr`,
        solution: `a) En årlig minskning med $${pct}\\,\\%$ ger förändringsfaktorn $1 - ${pct}/100 = ${String(base).replace('.', ',')}$, så $V(t) = ${v0} \\cdot ${String(base).replace('.', ',')}^t$.\nb) $V(${years}) = ${v0} \\cdot ${String(base).replace('.', ',')}^${years} \\approx ${vEnd} \\approx ${Math.round(vEnd / 100) * 100}$ kr.`,
        grading:
          'E: Ställer upp korrekt exponentialfunktion V(t) (+1 E).\nC: Beräknar värdet efter t år med korrekt avrundning (+1 C).',
        points: { e: 1, c: 1, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma1c-fun-a-1',
    course: COURSE_1C,
    part: 'Delprov A',
    topic: T1_FUN,
    level: 'A',
    category: 'Resonemang',
    generate() {
      const plan = pick([
        { k: 40, m: 300, p: 60, eq: 15 },
        { k: 50, m: 400, p: 75, eq: 16 },
        { k: 30, m: 240, p: 50, eq: 12 },
      ]);
      return {
        id: uid('ma1c-fun-a-1'),
        course: COURSE_1C,
        part: 'Delprov A',
        topic: T1_FUN,
        level: 'A',
        category: 'Resonemang',
        prompt: `Ett gym erbjuder två betalningsalternativ:\n- **Alternativ A:** Månadsavgift $${plan.m}$ kr samt $${plan.k}$ kr per träningspass.\n- **Alternativ B:** Ingen månadsavgift, men $${plan.p}$ kr per träningspass.\n\nBestäm algebraiskt för vilket antal träningspass per månad som **Alternativ A** är billigare än **Alternativ B**.`,
        shortAnswer: `Minst $${plan.eq + 1}$ träningspass per månad (brytpunkt vid $${plan.eq}$ pass)`,
        solution: `Låt $x$ vara antalet träningspass per månad. Alternativ A kostar $K_A(x) = ${plan.k}x + ${plan.m}$ och Alternativ B kostar $K_B(x) = ${plan.p}x$.\nOlikheten $K_A(x) < K_B(x)$ ger:\n$$${plan.k}x + ${plan.m} < ${plan.p}x \\Leftrightarrow ${plan.m} < ${plan.p - plan.k}x \\Leftrightarrow x > ${plan.eq}.$$\nEftersom $x$ är ett heltal är Alternativ A billigare från och med $${plan.eq + 1}$ träningspass per månad.`,
        grading:
          'E: Tecknar kostnadsuttryck för båda alternativen (+1 E).\nC: Löser ekvationen eller olikheten och hittar brytpunkten (+1 C).\nA: Tolkar olikheten i heltal och anger minst x + 1 pass (+1 A).',
        points: { e: 1, c: 1, a: 1 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma1c-stat-e-1',
    course: COURSE_1C,
    part: 'Delprov A',
    topic: T1_STAT,
    level: 'E',
    category: 'Standard',
    generate() {
      const red = pick([3, 4, 5]);
      const blue = pick([5, 6, 7]);
      const total = red + blue;
      const num = red * (red - 1);
      const den = total * (total - 1);
      const g = gcd(num, den);
      return {
        id: uid('ma1c-stat-e-1'),
        course: COURSE_1C,
        part: 'Delprov A',
        topic: T1_STAT,
        level: 'E',
        category: 'Standard',
        prompt: `I en skål ligger $${red}$ röda och $${blue}$ blå kulor. Du drar slumpvis två kulor efter varandra **utan återläggning**. Beräkna sannolikheten att båda kulorna är röda. Svara i enklaste bråkform.`,
        shortAnswer: `$\\dfrac{${num / g}}{${den / g}}$`,
        solution: `Vid första dragningen är sannolikheten för röd kula $\\dfrac{${red}}{${total}}$.\nVid andra dragningen återstår $${red - 1}$ röda kulor av totalt $${total - 1}$ kulor:\n$$P(\\text{två röda}) = \\dfrac{${red}}{${total}} \\cdot \\dfrac{${red - 1}}{${total - 1}} = \\dfrac{${num}}{${den}} = \\dfrac{${num / g}}{${den / g}}.$$`,
        grading:
          'E: Tar hänsyn till att antalet kulor minskar utan återläggning (+1 E).\nE: Beräknar och förkortar sannolikheten korrekt (+1 E).',
        points: { e: 2, c: 0, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma1c-stat-c-1',
    course: COURSE_1C,
    part: 'Delprov B',
    topic: T1_STAT,
    level: 'C',
    category: 'Problemlösning',
    generate() {
      const p = pick([0.6, 0.7, 0.8]);
      const n = pick([3, 4]);
      const miss = Math.round((1 - p) * 10) / 10;
      const probAtLeastOne = 1 - Math.pow(miss, n);
      const pct = (probAtLeastOne * 100).toFixed(1).replace('.', ',');
      return {
        id: uid('ma1c-stat-c-1'),
        course: COURSE_1C,
        part: 'Delprov B',
        topic: T1_STAT,
        level: 'C',
        category: 'Problemlösning',
        prompt: `Sannolikheten att en basketspelare sätter ett straffkast är $${String(p).replace('.', ',')}$. Spelaren kastar $${n}$ oberoende straffkast. Beräkna sannolikheten att spelaren sätter **minst ett** av kasten. Svara i procent med en decimal.`,
        shortAnswer: `$${pct}\\,\\%$`,
        solution: `Komplementhändelsen till "minst ett träff" är "inga träffar" (alla $${n}$ kast missar).\nSannolikheten för miss är $1 - ${String(p).replace('.', ',')} = ${String(miss).replace('.', ',')}$.\n$$P(\\text{minst en träff}) = 1 - ${String(miss).replace('.', ',')}^${n} \\approx ${pct}\\,\\%.$$`,
        grading:
          'E: Beräknar sannolikheten för att missa samtliga kast (+1 E).\nC: Använder komplementhändelsen korrekt och anger svar i procent (+1 C).',
        points: { e: 1, c: 1, a: 0 },
        source: 'builtin',
      };
    },
  },

  // =========================================================================
  // MATEMATIK – NIVÅ 2c (12 mallar)
  // =========================================================================
  {
    id: 'ma2c-alg-e-1',
    course: COURSE_2C,
    part: 'Delprov A',
    topic: T2_ALG,
    level: 'E',
    category: 'Standard',
    generate() {
      const a = pick([3, 4, 5, 6]);
      return {
        id: uid('ma2c-alg-e-1'),
        course: COURSE_2C,
        part: 'Delprov A',
        topic: T2_ALG,
        level: 'E',
        category: 'Standard',
        prompt: `Utveckla och förenkla uttrycket $$(x + ${a})^2 - (x - ${a})(x + ${a})$$ så långt som möjligt.`,
        shortAnswer: `$${2 * a}x + ${2 * a * a}$`,
        solution: `Med första kvadreringsregeln och konjugatregeln får vi:\n$$(x^2 + ${2 * a}x + ${a * a}) - (x^2 - ${a * a}) = x^2 + ${2 * a}x + ${a * a} - x^2 + ${a * a} = ${2 * a}x + ${2 * a * a}.$$`,
        grading:
          'E: Utvecklar parenteserna med kvadrerings- och konjugatregeln (+1 E).\nE: Förenklar tecknen och uttrycket helt korrekt (+1 E).',
        points: { e: 2, c: 0, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma2c-alg-e-2',
    course: COURSE_2C,
    part: 'Delprov A',
    topic: T2_ALG,
    level: 'E',
    category: 'Standard',
    generate() {
      const x = pick([2, 3, 4, 5]);
      const y = pick([1, 2, 3, 4]);
      const sum = x + y;
      const diff = 2 * x - y;
      return {
        id: uid('ma2c-alg-e-2'),
        course: COURSE_2C,
        part: 'Delprov A',
        topic: T2_ALG,
        level: 'E',
        category: 'Standard',
        prompt: `Lös ekvationssystemet algebraiskt:\n$$\\begin{cases} x + y = ${sum} \\\\ 2x - y = ${diff} \\end{cases}$$`,
        shortAnswer: `$x = ${x}$, $y = ${y}$`,
        solution: `Additionsmetoden (addera ekvationerna ledvis) eliminerar $y$:\n$$(x + y) + (2x - y) = ${sum} + ${diff} \\Rightarrow 3x = ${sum + diff} \\Rightarrow x = ${x}.$$\nInsättning i första ekvationen ger $${x} + y = ${sum} \\Rightarrow y = ${y}$.`,
        grading:
          'E: Eliminerar en variabel och bestämmer dess värde (+1 E).\nE: Bestämmer även den andra variabeln korrekt (+1 E).',
        points: { e: 2, c: 0, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma2c-alg-c-1',
    course: COURSE_2C,
    part: 'Delprov B',
    topic: T2_ALG,
    level: 'C',
    category: 'Standard',
    generate() {
      const c = pick([400, 600, 1000]);
      const mult = pick([2, 3, 4]);
      const base = pick([1.08, 1.12, 1.15]);
      const rhs = c * mult;
      const ans = (Math.log(mult) / Math.log(base)).toFixed(1).replace('.', ',');
      return {
        id: uid('ma2c-alg-c-1'),
        course: COURSE_2C,
        part: 'Delprov B',
        topic: T2_ALG,
        level: 'C',
        category: 'Standard',
        prompt: `Lös exponentialekvationen $${c} \\cdot ${String(base).replace('.', ',')}^x = ${rhs}$ med hjälp av logaritmer. Svara med en decimal.`,
        shortAnswer: `$x \\approx ${ans}$`,
        solution: `Dividera båda led med $${c}$:\n$$${String(base).replace('.', ',')}^x = ${mult}$$\nLogaritmera båda led:\n$$x \\cdot \\lg(${String(base).replace('.', ',')}) = \\lg(${mult}) \\Rightarrow x = \\dfrac{\\lg(${mult})}{\\lg(${String(base).replace('.', ',')})} \\approx ${ans}.$$`,
        grading:
          'E: Dividerar med startvärdet och tecknar potensekvationen (+1 E).\nC: Löser ekvationen med logaritmer och anger korrekt närmevärde (+1 C).',
        points: { e: 1, c: 1, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma2c-alg-a-1',
    course: COURSE_2C,
    part: 'Delprov A',
    topic: T2_ALG,
    level: 'A',
    category: 'Resonemang',
    generate() {
      const p = pick([2, 3]);
      const q = pick([3, 4, 5]);
      const r = pick([5, 7, 8]);
      return {
        id: uid('ma2c-alg-a-1'),
        course: COURSE_2C,
        part: 'Delprov A',
        topic: T2_ALG,
        level: 'A',
        category: 'Resonemang',
        prompt: `Betrakta det linjära ekvationssystemet:\n$$\\begin{cases} ${p}x + ${q}y = ${r} \\\\ ${2 * p}x + ay = b \\end{cases}$$\nBestäm konstanterna $a$ och $b$ så att ekvationssystemet\na) har oändligt många lösningar,\nb) saknar lösning. Motivera geometriskt med räta linjer.`,
        shortAnswer: `a) $a = ${2 * q}$, $b = ${2 * r}$  b) $a = ${2 * q}$, $b \\neq ${2 * r}$`,
        solution: `Om vi multiplicerar den första ekvationen med $2$ får vi $${2 * p}x + ${2 * q}y = ${2 * r}$.\na) För att ekvationerna ska beskriva exakt samma linje (oändligt många skärningspunkter) krävs $a = ${2 * q}$ och $b = ${2 * r}$.\nb) För att linjerna ska vara parallella men skilda åt (ingen skärningspunkt) krävs samma lutning, dvs. $a = ${2 * q}$, men skilda $y$-värden, dvs. $b \\neq ${2 * r}$.`,
        grading:
          'C: Bestämmer villkoren för oändligt många lösningar korrekt (+1 C).\nA: Anger villkoren för att lösning saknas och ger en fullständig geometrisk motivering (+2 A).',
        points: { e: 0, c: 1, a: 2 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma2c-fun-e-1',
    course: COURSE_2C,
    part: 'Delprov A',
    topic: T2_FUN,
    level: 'E',
    category: 'Standard',
    generate() {
      const pair = pick([
        [2, 4],
        [2, 6],
        [3, 5],
        [4, 6],
      ]);
      const [r1, r2] = pair;
      const p = -(r1 + r2);
      const q = r1 * r2;
      return {
        id: uid('ma2c-fun-e-1'),
        course: COURSE_2C,
        part: 'Delprov A',
        topic: T2_FUN,
        level: 'E',
        category: 'Standard',
        prompt: `Lös andragradsekvationen $x^2 ${p}x + ${q} = 0$ med $pq$-formeln.`,
        shortAnswer: `$x_1 = ${r1}$, $x_2 = ${r2}$`,
        solution: `Med $p = ${p}$ och $q = ${q}$ ger $pq$-formeln:\n$$x = ${-p / 2} \\pm \\sqrt{\\left(${-p / 2}\\right)^2 - ${q}} = ${-p / 2} \\pm \\sqrt{${(p / 2) * (p / 2) - q}} = ${-p / 2} \\pm ${(r2 - r1) / 2}.$$\nRötterna blir $x_1 = ${r1}$ och $x_2 = ${r2}$.`,
        grading:
          'E: Sätter in korrekta värden i pq-formeln (+1 E).\nE: Beräknar båda rötterna korrekt (+1 E).',
        points: { e: 2, c: 0, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma2c-fun-c-1',
    course: COURSE_2C,
    part: 'Delprov A',
    topic: T2_FUN,
    level: 'C',
    category: 'Standard',
    generate() {
      const h = pick([2, 3, 4]);
      const c = pick([5, 11, 14]);
      const minVal = c - h * h;
      return {
        id: uid('ma2c-fun-c-1'),
        course: COURSE_2C,
        part: 'Delprov A',
        topic: T2_FUN,
        level: 'C',
        category: 'Standard',
        prompt: `En andragradsfunktion ges av $f(x) = x^2 - ${2 * h}x + ${c}$. Bestäm parabelns symmetrilinje samt funktionens minsta värde.`,
        shortAnswer: `Symmetrilinje: $x = ${h}$, minsta värde: $${minVal}$`,
        solution: `Symmetrilinjen ligger i $x = -\\dfrac{p}{2} = \\dfrac{${2 * h}}{2} = ${h}$.\nEftersom koefficienten framför $x^2$ är positiv har parabeln ett minimum på symmetrilinjen:\n$$f(${h}) = ${h}^2 - ${2 * h} \\cdot ${h} + ${c} = ${h * h - 2 * h * h + c} = ${minVal}.$$`,
        grading:
          'E: Bestämmer symmetrilinjen x = h korrekt (+1 E).\nC: Beräknar funktionens minsta värde korrekt (+1 C).',
        points: { e: 1, c: 1, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma2c-fun-c-2',
    course: COURSE_2C,
    part: 'Delprov A',
    topic: T2_FUN,
    level: 'C',
    category: 'Standard',
    generate() {
      const cfg = pick([
        { c: 3, d: 2, x1: 0, x2: 4 },
        { c: 8, d: 3, x1: -1, x2: 5 },
        { c: 15, d: 4, x1: -2, x2: 6 },
      ]);
      const y1 = 2 * cfg.x1 + cfg.c;
      const y2 = 2 * cfg.x2 + cfg.c;
      return {
        id: uid('ma2c-fun-c-2'),
        course: COURSE_2C,
        part: 'Delprov A',
        topic: T2_FUN,
        level: 'C',
        category: 'Standard',
        prompt: `Bestäm koordinaterna för skärningspunkterna mellan parabeln $y = x^2 - 2x + 3$ och den räta linjen $y = 2x + ${cfg.c}$.`,
        shortAnswer: `$(${cfg.x1}, ${y1})$ och $(${cfg.x2}, ${y2})$`,
        solution: `Sätt funktionsuttrycken lika:\n$$x^2 - 2x + 3 = 2x + ${cfg.c} \\Leftrightarrow x^2 - 4x + ${3 - cfg.c} = 0.$$\nMed $pq$-formeln fås $x = 2 \\pm \\sqrt{4 - (${3 - cfg.c})} = 2 \\pm ${cfg.d}$, vilket ger $x_1 = ${cfg.x1}$ och $x_2 = ${cfg.x2}$.\nInsättning i $y = 2x + ${cfg.c}$ ger $y_1 = ${y1}$ och $y_2 = ${y2}$.`,
        grading:
          'E: Ställer upp ekvationen för skärningspunkterna (+1 E).\nC: Bestämmer både x- och y-koordinaterna för båda punkterna (+2 C).',
        points: { e: 1, c: 2, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma2c-fun-a-1',
    course: COURSE_2C,
    part: 'Delprov A',
    topic: T2_FUN,
    level: 'A',
    category: 'Problemlösning',
    generate() {
      const a = pick([1, 2, 3]);
      const b = pick([3, 4, 5]);
      const k = pick([-2, 2, 3]);
      const y0 = -k * a * b;
      const bCoef = k * (a - b);
      const bTerm =
        bCoef === 0
          ? ''
          : bCoef > 0
            ? `+ ${bCoef}x `
            : `- ${Math.abs(bCoef)}x `;
      const cTerm = y0 >= 0 ? `+ ${y0}` : `- ${Math.abs(y0)}`;
      return {
        id: uid('ma2c-fun-a-1'),
        course: COURSE_2C,
        part: 'Delprov A',
        topic: T2_FUN,
        level: 'A',
        category: 'Problemlösning',
        prompt: `En andragradsfunktion $f$ har nollställena $x_1 = -${a}$ och $x_2 = ${b}$, och dess graf skär $y$-axeln i punkten $(0, ${y0})$. Bestäm funktionsuttrycket $f(x)$ på formen $f(x) = ax^2 + bx + c$.`,
        shortAnswer: `$f(x) = ${k}x^2 ${bTerm}${cTerm}$`,
        solution: `Med nollställena i faktorform kan funktionen skrivas:\n$$f(x) = k(x + ${a})(x - ${b}).$$\nVillkoret $f(0) = ${y0}$ ger:\n$$k(0 + ${a})(0 - ${b}) = ${y0} \\Rightarrow ${-a * b}k = ${y0} \\Rightarrow k = ${k}.$$\nUtveckling ger $f(x) = ${k}(x^2 + ${a - b}x - ${a * b}) = ${k}x^2 ${bTerm}${cTerm}$.`,
        grading:
          'C: Ställer upp andragradsfunktionen i faktorform med okänd konstant k (+1 C).\nA: Bestämmer k med punkten och utvecklar funktionsuttrycket fullständigt (+2 A).',
        points: { e: 0, c: 1, a: 2 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma2c-geo-e-1',
    course: COURSE_2C,
    part: 'Delprov A',
    topic: T2_GEO,
    level: 'E',
    category: 'Standard',
    generate() {
      const central = pick([74, 86, 98, 116]);
      return {
        id: uid('ma2c-geo-e-1'),
        course: COURSE_2C,
        part: 'Delprov A',
        topic: T2_GEO,
        level: 'E',
        category: 'Standard',
        prompt: `Punkterna $A$, $B$ och $C$ ligger på en cirkel med medelpunkten $M$. Medelpunktsvinkeln $\\angle AMB = ${central}^\\circ$. Bestäm storleken på randvinkeln $\\angle ACB$ då $C$ ligger på den större cirkelbågen mellan $A$ och $B$.`,
        shortAnswer: `$${central / 2}^\\circ$`,
        solution: `Enligt randvinkelsatsen är medelpunktsvinkeln dubbelt så stor som en randvinkel på samma cirkelbåge:\n$$\\angle ACB = \\dfrac{${central}^\\circ}{2} = ${central / 2}^\\circ.$$`,
        grading:
          'E: Tillämpar randvinkelsatsen och beräknar vinkeln korrekt (+1 E).',
        points: { e: 1, c: 0, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma2c-geo-c-1',
    course: COURSE_2C,
    part: 'Delprov A',
    topic: T2_GEO,
    level: 'C',
    category: 'Standard',
    generate() {
      const cfg = pick([
        { a: 4, b: 6, c: 3, x: 8 },
        { a: 6, b: 6, c: 4, x: 9 },
        { a: 4, b: 9, c: 6, x: 6 },
      ]);
      return {
        id: uid('ma2c-geo-c-1'),
        course: COURSE_2C,
        part: 'Delprov A',
        topic: T2_GEO,
        level: 'C',
        category: 'Standard',
        prompt: `Två kordor i en cirkel skär varandra i punkten $P$. Den ena kordan delas av $P$ i två delar med längderna $${cfg.a}$ cm och $${cfg.b}$ cm. Den andra kordan delas av $P$ i två delar med längderna $${cfg.c}$ cm och $x$ cm. Bestäm $x$.`,
        shortAnswer: `$x = ${cfg.x}$ cm`,
        solution: `Enligt kordasatsen är produkten av delsträckorna lika för båda kordorna:\n$${cfg.c} \\cdot x = ${cfg.a} \\cdot ${cfg.b} \\Leftrightarrow ${cfg.c}x = ${cfg.a * cfg.b} \\Leftrightarrow x = ${cfg.x}\\text{ cm}.$$`,
        grading:
          'E: Ställer upp sambandet enligt kordasatsen (+1 E).\nC: Beräknar x korrekt (+1 C).',
        points: { e: 1, c: 1, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma2c-stat-e-1',
    course: COURSE_2C,
    part: 'Delprov A',
    topic: T2_STAT,
    level: 'E',
    category: 'Standard',
    generate() {
      const base = pick([10, 14, 20]);
      const data = [
        base,
        base + 2,
        base + 4,
        base + 7,
        base + 10,
        base + 14,
        base + 18,
      ];
      return {
        id: uid('ma2c-stat-e-1'),
        course: COURSE_2C,
        part: 'Delprov A',
        topic: T2_STAT,
        level: 'E',
        category: 'Standard',
        prompt: `Följande sju mätvärden är ordnade i storleksordning:\n$$${data.join(', \\; ')}$$\nBestäm medianen, undre kvartilen $Q_1$, övre kvartilen $Q_3$ samt kvartilavståndet.`,
        shortAnswer: `Median: $${data[3]}$, $Q_1 = ${data[1]}$, $Q_3 = ${data[5]}$, kvartilavstånd: $12$`,
        solution: `- Medianen är det mittersta (fjärde) värdet: $${data[3]}$.\n- Undre kvartilen $Q_1$ är medianen av de tre lägre värdena ($${data[0]}, ${data[1]}, ${data[2]}$), dvs. $${data[1]}$.\n- Övre kvartilen $Q_3$ är medianen av de tre högre värdena ($${data[4]}, ${data[5]}, ${data[6]}$), dvs. $${data[5]}$.\n- Kvartilavståndet är $Q_3 - Q_1 = ${data[5]} - ${data[1]} = 12$.`,
        grading:
          'E: Bestämmer medianen samt Q1 och Q3 korrekt (+1 E).\nE: Beräknar kvartilavståndet korrekt (+1 E).',
        points: { e: 2, c: 0, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma2c-stat-c-1',
    course: COURSE_2C,
    part: 'Delprov A',
    topic: T2_STAT,
    level: 'C',
    category: 'Förståelse',
    generate() {
      const mu = pick([500, 750, 1000]);
      const sigma = pick([10, 15, 20]);
      return {
        id: uid('ma2c-stat-c-1'),
        course: COURSE_2C,
        part: 'Delprov A',
        topic: T2_STAT,
        level: 'C',
        category: 'Förståelse',
        prompt: `Vikten hos förpackningar från en maskin är normalfördelad med medelvärdet $\\mu = ${mu}$ g och standardavvikelsen $\\sigma = ${sigma}$ g. Hur många procent av förpackningarna väger mer än $${mu + sigma}$ g?`,
        shortAnswer: `$15{,}9\\,\\%$`,
        solution: `Gränsen $${mu + sigma}$ g ligger exakt en standardavvikelse ovanför medelvärdet ($\\mu + \\sigma$).\nI en normalfördelning ligger $68{,}2\\,\\%$ inom $\\mu \\pm \\sigma$, vilket lämnar $100\\,\\% - 68{,}2\\,\\% = 31{,}8\\,\\%$ i de båda svansarna tillsammans.\nPå grund av symmetrin väger hälften av dessa, dvs. $\\dfrac{31{,}8\\,\\%}{2} = 15{,}9\\,\\%$, mer än $${mu + sigma}$ g.`,
        grading:
          'E: Identifierar att gränsen motsvarar en standardavvikelse över medelvärdet (+1 E).\nC: Använder normalfördelningens symmetri och anger 15,9 % (+1 C).',
        points: { e: 1, c: 1, a: 0 },
        source: 'builtin',
      };
    },
  },

  // =========================================================================
  // MATEMATIK – FORTSÄTTNING NIVÅ 1 / 3c (12 mallar)
  // =========================================================================
  {
    id: 'ma3c-alg-e-1',
    course: COURSE_3C,
    part: 'Delprov A',
    topic: T3_ALG,
    level: 'E',
    category: 'Standard',
    generate() {
      const a = pick([2, 3, 4, 5]);
      return {
        id: uid('ma3c-alg-e-1'),
        course: COURSE_3C,
        part: 'Delprov A',
        topic: T3_ALG,
        level: 'E',
        category: 'Standard',
        prompt: `Förenkla det rationella uttrycket $$\\dfrac{x^2 - ${a * a}}{x^2 + ${a}x}$$ så långt som möjligt och ange för vilka $x$-värden det ursprungliga uttrycket inte är definierat.`,
        shortAnswer: `$\\dfrac{x - ${a}}{x}$; ej definierat för $x = 0$ och $x = -${a}$`,
        solution: `Faktorisera täljaren med konjugatregeln och bryt ut $x$ i nämnaren:\n$$\\dfrac{(x - ${a})(x + ${a})}{x(x + ${a})} = \\dfrac{x - ${a}}{x}.$$\nNämnaren $x(x + ${a}) = 0$ då $x = 0$ eller $x = -${a}$, så dessa värden är uteslutna.`,
        grading:
          'E: Faktoriserar täljare och nämnare och förkortar korrekt (+1 E).\nE: Anger båda värdena där uttrycket inte är definierat (+1 E).',
        points: { e: 2, c: 0, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma3c-alg-c-1',
    course: COURSE_3C,
    part: 'Delprov A',
    topic: T3_ALG,
    level: 'C',
    category: 'Standard',
    generate() {
      const a = pick([3, 5, 7]);
      const b = pick([5, 7, 9]);
      const x1 = (a + b) / 2;
      const x2 = (a - b) / 2;
      return {
        id: uid('ma3c-alg-c-1'),
        course: COURSE_3C,
        part: 'Delprov A',
        topic: T3_ALG,
        level: 'C',
        category: 'Standard',
        prompt: `Lös absolutbeloppsekvationen $|2x - ${a}| = ${b}$.`,
        shortAnswer: `$x_1 = ${x1}$, $x_2 = ${x2}$`,
        solution: `Definitionen av absolutbelopp ger två fall:\n1) $2x - ${a} = ${b} \\Rightarrow 2x = ${a + b} \\Rightarrow x_1 = ${x1}$\n2) $2x - ${a} = -${b} \\Rightarrow 2x = ${a - b} \\Rightarrow x_2 = ${x2}$.`,
        grading:
          'E: Ställer upp båda fallen för absolutbeloppet (+1 E).\nC: Löser båda ekvationerna korrekt (+1 C).',
        points: { e: 1, c: 1, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma3c-alg-a-1',
    course: COURSE_3C,
    part: 'Delprov A',
    topic: T3_ALG,
    level: 'A',
    category: 'Resonemang',
    generate() {
      const a = pick([2, 3, 4, 5]);
      return {
        id: uid('ma3c-alg-a-1'),
        course: COURSE_3C,
        part: 'Delprov A',
        topic: T3_ALG,
        level: 'A',
        category: 'Resonemang',
        prompt: `Beräkna det exakta gränsvärdet $$\\lim_{x \\to ${a}} \\dfrac{x^2 - ${a + 1}x + ${a}}{x - ${a}}$$ och förklara varför man inte kan sätta in $x = ${a}$ direkt i uttrycket.`,
        shortAnswer: `$${a - 1}$`,
        solution: `Direkt insättning av $x = ${a}$ ger det obestämda uttrycket $\\dfrac{0}{0}$ eftersom division med noll inte är definierad.\nGenom faktorisering av täljaren får vi:\n$$\\lim_{x \\to ${a}} \\dfrac{(x - ${a})(x - 1)}{x - ${a}} = \\lim_{x \\to ${a}} (x - 1) = ${a} - 1 = ${a - 1}.$$`,
        grading:
          'C: Faktoriserar täljaren och beräknar gränsvärdet korrekt (+1 C).\nA: Förklarar tydligt varför gränsvärdet existerar trots att uttrycket ej är definierat i punkten (+2 A).',
        points: { e: 0, c: 1, a: 2 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma3c-trig-e-1',
    course: COURSE_3C,
    part: 'Delprov B',
    topic: T3_TRIG,
    level: 'E',
    category: 'Standard',
    generate() {
      const b = pick([6, 8, 10]);
      const c = pick([5, 7, 9]);
      const angle = pick([32, 40, 55]);
      const area = (0.5 * b * c * Math.sin((angle * Math.PI) / 180))
        .toFixed(1)
        .replace('.', ',');
      return {
        id: uid('ma3c-trig-e-1'),
        course: COURSE_3C,
        part: 'Delprov B',
        topic: T3_TRIG,
        level: 'E',
        category: 'Standard',
        prompt: `I triangeln $ABC$ är sidan $b = ${b}$ cm, sidan $c = ${c}$ cm och den mellanliggande vinkeln $A = ${angle}^\\circ$. Beräkna triangelns area med en decimal.`,
        shortAnswer: `$${area}\\text{ cm}^2$`,
        solution: `Areasatsen ger:\n$$T = \\dfrac{b \\cdot c \\cdot \\sin A}{2} = \\dfrac{${b} \\cdot ${c} \\cdot \\sin(${angle}^\\circ)}{2} \\approx ${area}\\text{ cm}^2.$$`,
        grading:
          'E: Tillämpar areasatsen korrekt (+1 E).\nE: Beräknar triangelns area med rätt enhet (+1 E).',
        points: { e: 2, c: 0, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma3c-trig-c-1',
    course: COURSE_3C,
    part: 'Delprov B',
    topic: T3_TRIG,
    level: 'C',
    category: 'Problemlösning',
    generate() {
      const a = 6;
      const b = 8;
      const angleA = pick([32, 35, 38]);
      const sinB = (b * Math.sin((angleA * Math.PI) / 180)) / a;
      const b1 = (Math.asin(sinB) * 180) / Math.PI;
      const b2 = 180 - b1;
      return {
        id: uid('ma3c-trig-c-1'),
        course: COURSE_3C,
        part: 'Delprov B',
        topic: T3_TRIG,
        level: 'C',
        category: 'Problemlösning',
        prompt: `I en triangel $ABC$ gäller att $a = 6{,}0$ cm, $b = 8{,}0$ cm och vinkeln $A = ${angleA}^\\circ$. Bestäm de två möjliga storlekarna på vinkeln $B$. Svara med en decimal.`,
        shortAnswer: `$B_1 \\approx ${b1.toFixed(1).replace('.', ',')}^\\circ$ eller $B_2 \\approx ${b2.toFixed(1).replace('.', ',')}^\\circ$`,
        solution: `Sinussatsen ger:\n$$\\dfrac{\\sin B}{8{,}0} = \\dfrac{\\sin(${angleA}^\\circ)}{6{,}0} \\Rightarrow \\sin B = \\dfrac{8{,}0 \\cdot \\sin(${angleA}^\\circ)}{6{,}0} \\approx ${sinB.toFixed(4).replace('.', ',')}.$$\nDetta ger $B_1 \\approx ${b1.toFixed(1).replace('.', ',')}^\\circ$ eller $B_2 = 180^\\circ - B_1 \\approx ${b2.toFixed(1).replace('.', ',')}^\\circ$ (båda uppfyller $A + B < 180^\\circ$).`,
        grading:
          'E: Ställer upp sinussatsen och beräknar den spetsiga vinkeln B1 (+1 E).\nC: Anger även den trubbiga lösningen B2 = 180° - B1 (+2 C).',
        points: { e: 1, c: 2, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma3c-trig-a-1',
    course: COURSE_3C,
    part: 'Delprov B',
    topic: T3_TRIG,
    level: 'A',
    category: 'Problemlösning',
    generate() {
      const cfg = pick([
        { a: 5, b: 7, c: 8, num: 10, den: 70 },
        { a: 4, b: 5, c: 6, num: 5, den: 40 },
        { a: 6, b: 7, c: 9, num: 4, den: 84 },
      ]);
      const g = gcd(cfg.num, cfg.den);
      const deg = (
        (Math.acos(cfg.num / cfg.den) * 180) /
        Math.PI
      )
        .toFixed(1)
        .replace('.', ',');
      return {
        id: uid('ma3c-trig-a-1'),
        course: COURSE_3C,
        part: 'Delprov B',
        topic: T3_TRIG,
        level: 'A',
        category: 'Problemlösning',
        prompt: `En triangel har sidorna $a = ${cfg.a}$ cm, $b = ${cfg.b}$ cm och $c = ${cfg.c}$ cm. Bestäm det exakta värdet på $\\cos C$ där $C$ är triangelns största vinkel, samt beräkna vinkeln $C$ med en decimal.`,
        shortAnswer: `$\\cos C = \\dfrac{${cfg.num / g}}{${cfg.den / g}}$, $C \\approx ${deg}^\\circ$`,
        solution: `Den största vinkeln ligger mitt emot den längsta sidan $c = ${cfg.c}$. Cosinussatsen ger:\n$$${cfg.c}^2 = ${cfg.a}^2 + ${cfg.b}^2 - 2 \\cdot ${cfg.a} \\cdot ${cfg.b} \\cdot \\cos C$$\n$$${cfg.c * cfg.c} = ${cfg.a * cfg.a + cfg.b * cfg.b} - ${cfg.den}\\cos C \\Rightarrow \\cos C = \\dfrac{${cfg.num}}{${cfg.den}} = \\dfrac{${cfg.num / g}}{${cfg.den / g}}.$$\nDetta ger $C = \\arccos\\left(\\dfrac{${cfg.num / g}}{${cfg.den / g}}\\right) \\approx ${deg}^\\circ$.`,
        grading:
          'C: Ställer upp cosinussatsen för den största vinkeln (+1 C).\nA: Bestämmer cos C exakt i förkortad form och beräknar vinkeln C korrekt (+2 A).',
        points: { e: 0, c: 1, a: 2 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma3c-der-e-1',
    course: COURSE_3C,
    part: 'Delprov A',
    topic: T3_DER,
    level: 'E',
    category: 'Standard',
    generate() {
      const a = pick([2, 3, 4]);
      const b = pick([3, 4, 5]);
      const c = pick([2, 5, 6]);
      return {
        id: uid('ma3c-der-e-1'),
        course: COURSE_3C,
        part: 'Delprov A',
        topic: T3_DER,
        level: 'E',
        category: 'Standard',
        prompt: `Bestäm $f'(x)$ då $f(x) = ${a}x^3 - ${b}x^2 + \\dfrac{${c}}{x}$.`,
        shortAnswer: `$f'(x) = ${3 * a}x^2 - ${2 * b}x - \\dfrac{${c}}{x^2}$`,
        solution: `Skriv om $\\dfrac{${c}}{x} = ${c}x^{-1}$ och derivera term för term:\n$$f'(x) = ${3 * a}x^2 - ${2 * b}x - ${c}x^{-2} = ${3 * a}x^2 - ${2 * b}x - \\dfrac{${c}}{x^2}.$$`,
        grading:
          'E: Deriverar polynomtermerna korrekt (+1 E).\nE: Deriverar termen c/x korrekt (+1 E).',
        points: { e: 2, c: 0, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma3c-der-c-1',
    course: COURSE_3C,
    part: 'Delprov A',
    topic: T3_DER,
    level: 'C',
    category: 'Standard',
    generate() {
      const a = pick([2, 3, 4]);
      const y2 = 8 - 2 * a;
      const k = 12 - a;
      return {
        id: uid('ma3c-der-c-1'),
        course: COURSE_3C,
        part: 'Delprov A',
        topic: T3_DER,
        level: 'C',
        category: 'Standard',
        prompt: `Bestäm ekvationen för tangenten till kurvan $y = x^3 - ${a}x$ i den punkt på kurvan där $x = 2$.`,
        shortAnswer: `$y = ${k}x - 16$`,
        solution: `För $x = 2$ är $y(2) = 2^3 - ${a} \\cdot 2 = ${y2}$, så tangeringspunkten är $(2, ${y2})$.\nDerivatan är $y'(x) = 3x^2 - ${a}$, vilket ger lutningen $k = y'(2) = 3 \\cdot 4 - ${a} = ${k}$.\nTangentens ekvation: $y - ${y2} = ${k}(x - 2) \\Rightarrow y = ${k}x - 16$.`,
        grading:
          'E: Beräknar tangeringspunktens koordinater och derivatan y\'(2) (+1 E).\nC: Ställer upp tangentens ekvation på formen y = kx + m (+1 C).',
        points: { e: 1, c: 1, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma3c-der-c-2',
    course: COURSE_3C,
    part: 'Delprov A',
    topic: T3_DER,
    level: 'C',
    category: 'Standard',
    generate() {
      const a = pick([1, 2, 3]);
      const b = pick([2, 4, 5]);
      const maxVal = 2 * a * a * a + b;
      const minVal = -2 * a * a * a + b;
      return {
        id: uid('ma3c-der-c-2'),
        course: COURSE_3C,
        part: 'Delprov A',
        topic: T3_DER,
        level: 'C',
        category: 'Standard',
        prompt: `Bestäm koordinaterna för samtliga extrempunkter till funktionen $f(x) = x^3 - ${3 * a * a}x + ${b}$ och avgör med teckentabell eller andraderivata deras karaktär.`,
        shortAnswer: `Lokalt maximum i $(-${a}, ${maxVal})$, lokalt minimum i $(${a}, ${minVal})$`,
        solution: `Derivatan är $f'(x) = 3x^2 - ${3 * a * a} = 3(x^2 - ${a * a}) = 0 \\Rightarrow x = \\pm ${a}$.\nAndraderivatan $f''(x) = 6x$ ger:\n- $f''(-${a}) = -${6 * a} < 0 \\Rightarrow$ lokalt maximum i $(-${a}, ${maxVal})$.\n- $f''(${a}) = ${6 * a} > 0 \\Rightarrow$ lokalt minimum i $(${a}, ${minVal})$.`,
        grading:
          'E: Deriverar och löser f\'(x) = 0 (+1 E).\nC: Bestämmer båda extrempunkternas koordinater och verifierar max/min (+2 C).',
        points: { e: 1, c: 2, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma3c-der-a-1',
    course: COURSE_3C,
    part: 'Delprov A',
    topic: T3_DER,
    level: 'A',
    category: 'Problemlösning',
    generate() {
      const total = pick([60, 80, 100]);
      const xOpt = total / 4;
      const yOpt = total / 2;
      const maxArea = xOpt * yOpt;
      return {
        id: uid('ma3c-der-a-1'),
        course: COURSE_3C,
        part: 'Delprov A',
        topic: T3_DER,
        level: 'A',
        category: 'Problemlösning',
        prompt: `En rektangulär hage ska hägnas in längs en rak husvägg så att stängsel endast behövs på tre av rektangelns sidor. Till detta finns $${total}$ meter stängsel. Bestäm med derivata den största möjliga arean som hagen kan få.`,
        shortAnswer: `$${maxArea}\\text{ m}^2$ (med sidorna $${xOpt}$ m och $${yOpt}$ m)`,
        solution: `Låt de två sidorna vinkelrätt mot väggen vara $x$ meter vardera. Då blir sidan längs väggen $y = ${total} - 2x$ meter (med $0 < x < ${total / 2}$).\nAreafunktionen är $A(x) = x(${total} - 2x) = ${total}x - 2x^2$.\nDerivering ger $A'(x) = ${total} - 4x = 0 \\Rightarrow x = ${xOpt}$.\nEftersom $A''(x) = -4 < 0$ ger $x = ${xOpt}$ ett globalt maximum på intervallet med $y = ${yOpt}$ m och maximala arean $A(${xOpt}) = ${maxArea}\\text{ m}^2$.`,
        grading:
          'C: Ställer upp en areafunktion i en variabel utifrån bivillkoret (+1 C).\nA: Bestämmer extrempunkten, verifierar maximum och beräknar maximal area (+2 A).',
        points: { e: 0, c: 1, a: 2 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma3c-int-e-1',
    course: COURSE_3C,
    part: 'Delprov A',
    topic: T3_INT,
    level: 'E',
    category: 'Standard',
    generate() {
      const a = pick([2, 3, 4]);
      const ans = a * a * a + a * a;
      return {
        id: uid('ma3c-int-e-1'),
        course: COURSE_3C,
        part: 'Delprov A',
        topic: T3_INT,
        level: 'E',
        category: 'Standard',
        prompt: `Beräkna det exakta värdet av integralen $$\\int_0^${a} (3x^2 + 2x)\\,dx.$$`,
        shortAnswer: `$${ans}$`,
        solution: `En primitiv funktion är $F(x) = x^3 + x^2$:\n$$\\int_0^${a} (3x^2 + 2x)\\,dx = [x^3 + x^2]_0^${a} = (${a}^3 + ${a}^2) - 0 = ${ans}.$$`,
        grading:
          'E: Bestämmer korrekt primitiv funktion (+1 E).\nE: Beräknar integralens exakta värde (+1 E).',
        points: { e: 2, c: 0, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma3c-int-c-1',
    course: COURSE_3C,
    part: 'Delprov A',
    topic: T3_INT,
    level: 'C',
    category: 'Standard',
    generate() {
      const k = pick([3, 6]);
      const areaText = k === 3 ? '$4{,}5$ a.e.' : '$36$ a.e.';
      return {
        id: uid('ma3c-int-c-1'),
        course: COURSE_3C,
        part: 'Delprov A',
        topic: T3_INT,
        level: 'C',
        category: 'Standard',
        prompt: `Beräkna arean av det område som begränsas av kurvan $y = x^2$ och den räta linjen $y = ${k}x$.`,
        shortAnswer: areaText,
        solution: `Skärningspunkterna ges av $x^2 = ${k}x \\Leftrightarrow x(x - ${k}) = 0 \\Rightarrow x_1 = 0$ och $x_2 = ${k}$.\nPå intervallet $0 \\le x \\le ${k}$ ligger linjen över kurvan ($${k}x \\ge x^2$):\n$$A = \\int_0^${k} (${k}x - x^2)\\,dx = \\left[\\dfrac{${k}x^2}{2} - \\dfrac{x^3}{3}\\right]_0^${k} = \\dfrac{${k * k * k}}{2} - \\dfrac{${k * k * k}}{3} = \\dfrac{${k * k * k}}{6} = ${k === 3 ? '4{,}5' : '36'}\\text{ a.e.}$$`,
        grading:
          'E: Bestämmer integrationsgränserna x = 0 och x = k (+1 E).\nC: Ställer upp och beräknar integralen för arean mellan kurvorna (+2 C).',
        points: { e: 1, c: 2, a: 0 },
        source: 'builtin',
      };
    },
  },

  // =========================================================================
  // MATEMATIK – FORTSÄTTNING NIVÅ 2 / 4 (36 mallar)
  // =========================================================================
  // ================= TRIGONOMETRI (9 mallar) =================
  {
    id: 'trig-e-1',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Trigonometri',
    level: 'E',
    category: 'Standard',
    generate() {
      const k = pick([2, 3, 4]);
      return {
        id: `trig-e-1-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Trigonometri',
        level: 'E',
        category: 'Standard',
        prompt: `Lös ekvationen $\\sin(${k}x) = \\dfrac{1}{2}$ i intervallet $0 \\le x \\le \\pi$. Svara exakt i radianer.`,
        shortAnswer:
          k === 2
            ? '$x_1 = \\dfrac{\\pi}{12}$, $x_2 = \\dfrac{5\\pi}{12}$'
            : k === 3
            ? '$x_1 = \\dfrac{\\pi}{18}$, $x_2 = \\dfrac{5\\pi}{18}$, $x_3 = \\dfrac{13\\pi}{18}$, $x_4 = \\dfrac{17\\pi}{18}$'
            : '$x_1 = \\dfrac{\\pi}{24}$, $x_2 = \\dfrac{5\\pi}{24}$, $x_3 = \\dfrac{13\\pi}{24}$, $x_4 = \\dfrac{17\\pi}{24}$',
        solution: `Ekvationen $\\sin(${k}x) = \\dfrac{1}{2}$ ger:\n1) $${k}x = \\dfrac{\\pi}{6} + n \\cdot 2\\pi \\Rightarrow x = \\dfrac{\\pi}{${6 * k}} + n \\cdot \\dfrac{2\\pi}{${k}}$\n2) $${k}x = \\dfrac{5\\pi}{6} + n \\cdot 2\\pi \\Rightarrow x = \\dfrac{5\\pi}{${6 * k}} + n \\cdot \\dfrac{2\\pi}{${k}}$\nGenom att sätta in $n = 0, 1, \\dots$ väljs de lösningar som ligger i $[0, \\pi]$.`,
        grading:
          'E: Anges korrekta grundvinklar med period (+1 E).\nE: Samtliga lösningar i det angivna intervallet anges exakt (+1 E).',
        points: { e: 2, c: 0, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'trig-e-2',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Trigonometri',
    level: 'E',
    category: 'Standard',
    generate() {
      const a = pick([3, 4, 5]);
      const b = pick([2, 3]);
      return {
        id: `trig-e-2-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Trigonometri',
        level: 'E',
        category: 'Standard',
        prompt: `Förenkla uttrycket $${a}\\sin^2 x + ${a}\\cos^2 x + ${b}\\sin(2x) - ${b * 2}\\sin x\\cos x$ så långt som möjligt.`,
        shortAnswer: `$${a}$`,
        solution: `Vi bryter ut $${a}$ ur de två första termerna och använder $\\sin(2x) = 2\\sin x\\cos x$:\n$$${a}(\\sin^2 x + \\cos^2 x) + ${b} \\cdot 2\\sin x\\cos x - ${b * 2}\\sin x\\cos x = ${a} \\cdot 1 + 0 = ${a}.$$`,
        grading:
          'E: Använder trigonometriska ettan eller formeln för dubbla vinkeln (+1 E).\nE: Slutför förenklingen korrekt till konstanten (+1 E).',
        points: { e: 2, c: 0, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'trig-e-3',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Trigonometri',
    level: 'E',
    category: 'Förståelse',
    generate() {
      const amp = pick([3, 4, 5]);
      const mid = pick([2, 6, 8]);
      const period = pick([4, 6, 12]);
      return {
        id: `trig-e-3-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Trigonometri',
        level: 'E',
        category: 'Förståelse',
        prompt: `En trigonometrisk funktion ges av $f(x) = ${amp}\\sin\\left(\\dfrac{2\\pi}{${period}} x\\right) + ${mid}$. Bestäm funktionens största värde, minsta värde samt period och förklara hur de avläses ur funktionsuttrycket.`,
        shortAnswer: `Största värde: $${mid + amp}$, minsta värde: $${mid - amp}$, period: $${period}$`,
        solution: `Eftersom $-1 \\le \\sin\\left(\\dfrac{2\\pi}{${period}}x\\right) \\le 1$ gäller:\n- Största värde: $${amp} \\cdot 1 + ${mid} = ${mid + amp}$\n- Minsta värde: $${amp} \\cdot (-1) + ${mid} = ${mid - amp}$\n- Perioden är $T = \\dfrac{2\\pi}{2\\pi / ${period}} = ${period}$.`,
        grading:
          'E: Bestämmer korrekt största och minsta värde (+1 E).\nE: Bestämmer korrekt period (+1 E).',
        points: { e: 2, c: 0, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'trig-c-1',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Trigonometri',
    level: 'C',
    category: 'Standard',
    generate() {
      const a = pick([2, 3, 4]);
      return {
        id: `trig-c-1-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Trigonometri',
        level: 'C',
        category: 'Standard',
        prompt: `Lös ekvationen $${a}\\cos(2x) + ${a}\\sin x = ${a}$ exakt för $0 \\le x < 2\\pi$.`,
        shortAnswer: '$x_1 = 0$, $x_2 = \\pi$, $x_3 = \\dfrac{\\pi}{6}$, $x_4 = \\dfrac{5\\pi}{6}$',
        solution: `Dividera med $${a}$ och använd $\\cos(2x) = 1 - 2\\sin^2 x$:\n$$1 - 2\\sin^2 x + \\sin x = 1 \\Leftrightarrow \\sin x(1 - 2\\sin x) = 0.$$\nDetta ger $\\sin x = 0$ eller $\\sin x = \\dfrac{1}{2}$.\nI intervallet $0 \\le x < 2\\pi$ fås rötterna $x = 0$, $x = \\pi$, $x = \\dfrac{\\pi}{6}$ och $x = \\dfrac{5\\pi}{6}$.`,
        grading:
          'E: Ersätter $\\cos(2x)$ med ett uttryck i $\\sin x$ (+1 E).\nC: Faktoriserar ekvationen korrekt (+1 C).\nC: Anger samtliga fyra exakta lösningar i intervallet (+1 C).',
        points: { e: 1, c: 2, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'trig-c-2',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Trigonometri',
    level: 'C',
    category: 'Standard',
    generate() {
      const k = pick([2, 3, 4]);
      return {
        id: `trig-c-2-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Trigonometri',
        level: 'C',
        category: 'Standard',
        prompt: `Skriv uttrycket $y = ${k}\\sin x + ${k}\\sqrt{3}\\cos x$ på formen $y = C\\sin(x + v)$, där $C > 0$ och $0 \\le v < 2\\pi$.`,
        shortAnswer: `$y = ${2 * k}\\sin\\left(x + \\dfrac{\\pi}{3}\\right)$`,
        solution: `Vi har $a = ${k}$ och $b = ${k}\\sqrt{3}$.\nAmplituden blir $C = \\sqrt{${k}^2 + (${k}\\sqrt{3})^2} = \\sqrt{${k * k} + ${3 * k * k}} = ${2 * k}$.\nVinkeln $v$ ligger i första kvadranten och uppfyller $\\tan v = \\dfrac{${k}\\sqrt{3}}{${k}} = \\sqrt{3} \\Rightarrow v = \\dfrac{\\pi}{3}$.\nAlltså är $y = ${2 * k}\\sin\\left(x + \\dfrac{\\pi}{3}\\right)$.`,
        grading:
          'E: Beräknar amplituden $C$ korrekt (+1 E).\nC: Bestämmer fasförskjutningen $v$ exakt i radianer och ställer upp svaret (+1 C).',
        points: { e: 1, c: 1, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'trig-c-3',
    course: COURSE_4,
    part: 'Delprov B',
    topic: 'Trigonometri',
    level: 'C',
    category: 'Problemlösning',
    generate() {
      const h0 = pick([12, 14, 15]);
      const amp = pick([4, 5, 6]);
      const target = h0 + Math.round(amp * 0.5);
      return {
        id: `trig-c-3-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov B',
        topic: 'Trigonometri',
        level: 'C',
        category: 'Problemlösning',
        prompt: `Vattendjupet $y$ meter i en hamn kan beskrivas med modellen $y(t) = ${h0} + ${amp}\\cos\\left(\\dfrac{\\pi}{6} t\\right)$, där $t$ är tiden i timmar efter midnatt. Hur många timmar under det första dygnet ($0 \\le t \\le 24$) är vattendjupet minst $${target}$ meter?`,
        shortAnswer: '$8$ timmar',
        solution: `Vi löser olikheten $${h0} + ${amp}\\cos\\left(\\dfrac{\\pi}{6}t\\right) \\ge ${target} \\Leftrightarrow \\cos\\left(\\dfrac{\\pi}{6}t\\right) \\ge \\dfrac{1}{2}$.\nFörsta perioden ($0 \\le t \\le 12$) uppfylls detta då $0 \\le \\dfrac{\\pi}{6}t \\le \\dfrac{\\pi}{3}$ samt $\\dfrac{5\\pi}{3} \\le \\dfrac{\\pi}{6}t \\le 2\\pi$, vilket ger $0 \\le t \\le 2$ och $10 \\le t \\le 12$ (totalt $4$ timmar).\nUnder ett helt dygn (två perioder) blir den totala tiden $2 \\cdot 4 = 8$ timmar.`,
        grading:
          'E: Ställer upp ekvationen eller olikheten för gränsvärdet (+1 E).\nC: Bestämmer korrekt tidsintervall inom en period (+1 C).\nC: Anger sammanlagd tid under hela dygnet (+1 C).',
        points: { e: 1, c: 2, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'trig-a-1',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Trigonometri',
    level: 'A',
    category: 'Resonemang',
    generate() {
      return {
        id: `trig-a-1-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Trigonometri',
        level: 'A',
        category: 'Resonemang',
        prompt: `Visa att likheten $$\\dfrac{\\sin(2x)}{1 + \\cos(2x)} = \\tan x$$ gäller för alla $x$ där uttrycken är definierade, och ange vilka värden på $x$ som måste uteslutas.`,
        shortAnswer: 'Bevis via dubbla vinkeln; $x \\neq \\dfrac{\\pi}{2} + n\\pi$',
        solution: `Vänsterledet skrivs om med $\\sin(2x) = 2\\sin x\\cos x$ och $\\cos(2x) = 2\\cos^2 x - 1$:\n$$\\text{VL} = \\dfrac{2\\sin x\\cos x}{1 + (2\\cos^2 x - 1)} = \\dfrac{2\\sin x\\cos x}{2\\cos^2 x} = \\dfrac{\\sin x}{\\cos x} = \\tan x = \\text{HL}.$$\nNämnaren $1 + \\cos(2x) = 2\\cos^2 x = 0$ då $\\cos x = 0$, det vill säga $x = \\dfrac{\\pi}{2} + n\\pi$ ($n \\in \\mathbb{Z}$), vilket också är definitionsmängdens begränsning för $\\tan x$.`,
        grading:
          'E: Ersätter $\\sin(2x)$ eller $\\cos(2x)$ med korrekt formel (+1 E).\nC: Genomför hela förenklingen från VL till HL (+1 C).\nA: Anger samtliga uteslutna $x$-värden fullständigt med period (+1 A).',
        points: { e: 1, c: 1, a: 1 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'trig-a-2',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Trigonometri',
    level: 'A',
    category: 'Förståelse',
    generate() {
      const a = pick([2, 3, 4]);
      return {
        id: `trig-a-2-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Trigonometri',
        level: 'A',
        category: 'Förståelse',
        prompt: `För vilka värden på konstanten $k$ har ekvationen $${a}\\sin x + ${a}\\cos x = k$ exakt två lösningar i intervallet $0 \\le x < 2\\pi$? Motivera ditt resonemang.`,
        shortAnswer: `$-${a}\\sqrt{2} < k < ${a}\\sqrt{2}$`,
        solution: `Uttrycket i vänsterledet kan skrivas om som $${a}\\sqrt{2}\\sin\\left(x + \\dfrac{\\pi}{4}\\right)$.\nEn sinusfunktion antar varje värde strikt mellan sitt minimum ($-${a}\\sqrt{2}$) och sitt maximum ($${a}\\sqrt{2}$) exakt två gånger per period $2\\pi$.\nVid extrempunkterna $k = \\pm ${a}\\sqrt{2}$ finns endast en lösning per period. Alltså gäller $-${a}\\sqrt{2} < k < ${a}\\sqrt{2}$.`,
        grading:
          `C: Bestämmer funktionens amplitud $${a}\\sqrt{2}$ (+1 C).\nA: Motiverar strikta olikheter och utesluter extrempunkterna (+2 A).`,
        points: { e: 0, c: 1, a: 2 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'trig-a-3',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Trigonometri',
    level: 'A',
    category: 'Problemlösning',
    generate() {
      return {
        id: `trig-a-3-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Trigonometri',
        level: 'A',
        category: 'Problemlösning',
        prompt: `Lös ekvationen $\\sin(3x) + \\sin x = 0$ exakt i intervallet $0 \\le x \\le \\pi$. *(Tips: skriv $3x = 2x + x$ och $x = 2x - x$.)*`,
        shortAnswer: '$x_1 = 0$, $x_2 = \\dfrac{\\pi}{4}$, $x_3 = \\dfrac{\\pi}{2}$, $x_4 = \\dfrac{3\\pi}{4}$, $x_5 = \\pi$',
        solution: `Med additions- och subtraktionssatserna fås:\n$$\\sin(2x + x) + \\sin(2x - x) = (\\sin 2x\\cos x + \\cos 2x\\sin x) + (\\sin 2x\\cos x - \\cos 2x\\sin x) = 2\\sin(2x)\\cos x = 0.$$\nAlltså är $\\sin(2x) = 0$ eller $\\cos x = 0$, vilket i $[0, \\pi]$ ger $x = 0, \\dfrac{\\pi}{4}, \\dfrac{\\pi}{2}, \\dfrac{3\\pi}{4}, \\pi$.`,
        grading:
          'C: Omskriver vänsterledet till produktform (+1 C).\nA: Bestämmer samtliga fem exakta rötter i intervallet (+2 A).',
        points: { e: 0, c: 1, a: 2 },
        source: 'builtin',
      };
    },
  },

  // ================= DERIVATA & DIFFERENTIALEKVATIONER (9 mallar) =================
  {
    id: 'der-e-1',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Derivata och differentialekvationer',
    level: 'E',
    category: 'Standard',
    generate() {
      const a = pick([2, 3, 4]);
      const b = pick([3, 5, 7]);
      return {
        id: `der-e-1-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Derivata och differentialekvationer',
        level: 'E',
        category: 'Standard',
        prompt: `Bestäm $f'(x)$ då $f(x) = e^{${a}x} + \\sin(${b}x) - \\ln x$.`,
        shortAnswer: `$f'(x) = ${a}e^{${a}x} + ${b}\\cos(${b}x) - \\dfrac{1}{x}$`,
        solution: `Derivering term för term med kedjeregeln ger:\n$$f'(x) = ${a}e^{${a}x} + ${b}\\cos(${b}x) - \\dfrac{1}{x}.$$`,
        grading:
          'E: Deriverar två av termerna korrekt (+1 E).\nE: Samtliga tre termer deriverade korrekt inklusive inre derivator (+1 E).',
        points: { e: 2, c: 0, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'der-e-2',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Derivata och differentialekvationer',
    level: 'E',
    category: 'Standard',
    generate() {
      const k = pick([2, 3, 4]);
      const y0 = pick([5, 8, 10]);
      return {
        id: `der-e-2-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Derivata och differentialekvationer',
        level: 'E',
        category: 'Standard',
        prompt: `Lös differentialekvationen $y' + ${k}y = 0$ med begynnelsevillkoret $y(0) = ${y0}$.`,
        shortAnswer: `$y = ${y0}e^{-${k}x}$`,
        solution: `Den allmänna lösningen till $y' + ${k}y = 0$ är $y = C e^{-${k}x}$.\nVillkoret $y(0) = ${y0}$ ger $C e^0 = ${y0} \\Rightarrow C = ${y0}$.\nAlltså är $y = ${y0}e^{-${k}x}$.`,
        grading:
          'E: Anger korrekt allmän lösning $y = Ce^{-kx}$ (+1 E).\nE: Bestämmer konstanten $C$ med begynnelsevillkoret (+1 E).',
        points: { e: 2, c: 0, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'der-e-3',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Derivata och differentialekvationer',
    level: 'E',
    category: 'Standard',
    generate() {
      const a = pick([2, 3, 5]);
      return {
        id: `der-e-3-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Derivata och differentialekvationer',
        level: 'E',
        category: 'Standard',
        prompt: `Använd produktregeln för att bestämma $g'(x)$ då $g(x) = x^${a} \\cos x$.`,
        shortAnswer: `$g'(x) = ${a}x^{${a - 1}}\\cos x - x^${a}\\sin x$`,
        solution: `Med $u(x) = x^${a}$ och $v(x) = \\cos x$ ger produktregeln $g'(x) = u'(x)v(x) + u(x)v'(x)$:\n$$g'(x) = ${a}x^{${a - 1}}\\cos x + x^${a}(-\\sin x) = ${a}x^{${a - 1}}\\cos x - x^${a}\\sin x.$$`,
        grading:
          'E: Tillämpar produktregeln korrekt (+1 E).\nE: Förenklar uttrycket med korrekt tecken på $\\sin x$ (+1 E).',
        points: { e: 2, c: 0, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'der-c-1',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Derivata och differentialekvationer',
    level: 'C',
    category: 'Standard',
    generate() {
      const a = pick([2, 3, 4]);
      return {
        id: `der-c-1-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Derivata och differentialekvationer',
        level: 'C',
        category: 'Standard',
        prompt: `Bestäm $f'(x)$ och förenkla svaret så långt som möjligt då $f(x) = \\dfrac{e^{${a}x}}{x + 1}$.`,
        shortAnswer: `$f'(x) = \\dfrac{e^{${a}x}(${a}x + ${a - 1})}{(x + 1)^2}$`,
        solution: `Kvotregeln ger:\n$$f'(x) = \\dfrac{${a}e^{${a}x}(x + 1) - e^{${a}x} \\cdot 1}{(x + 1)^2} = \\dfrac{e^{${a}x}(${a}x + ${a} - 1)}{(x + 1)^2} = \\dfrac{e^{${a}x}(${a}x + ${a - 1})}{(x + 1)^2}.$$`,
        grading:
          'E: Tillämpar kvotregeln med korrekt inre derivata (+1 E).\nC: Bryter ut $e^{ax}$ och förenklar täljaren fullständigt (+1 C).',
        points: { e: 1, c: 1, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'der-c-2',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Derivata och differentialekvationer',
    level: 'C',
    category: 'Standard',
    generate() {
      const r1 = pick([2, 3]);
      const r2 = pick([1, 4]);
      const a = -(r1 + r2);
      const b = r1 * r2;
      return {
        id: `der-c-2-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Derivata och differentialekvationer',
        level: 'C',
        category: 'Standard',
        prompt: `Bestäm den allmänna lösningen till differentialekvationen $y'' ${a}y' + ${b}y = 0$.`,
        shortAnswer: `$y = C_1 e^{${r1}x} + C_2 e^{${r2}x}$`,
        solution: `Den karakteristiska ekvationen är $r^2 ${a}r + ${b} = 0$, som faktoriseras som $(r - ${r1})(r - ${r2}) = 0$ med rötterna $r_1 = ${r1}$ och $r_2 = ${r2}$.\nDen allmänna lösningen blir därför $y = C_1 e^{${r1}x} + C_2 e^{${r2}x}$.`,
        grading:
          'E: Ställer upp och löser den karakteristiska ekvationen (+1 E).\nC: Anger korrekt allmän lösning med två godtyckliga konstanter (+1 C).',
        points: { e: 1, c: 1, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'der-c-3',
    course: COURSE_4,
    part: 'Delprov B',
    topic: 'Derivata och differentialekvationer',
    level: 'C',
    category: 'Problemlösning',
    generate() {
      const t0 = pick([20, 22]);
      const tStart = pick([85, 90]);
      const k = pick([0.04, 0.05]);
      return {
        id: `der-c-3-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov B',
        topic: 'Derivata och differentialekvationer',
        level: 'C',
        category: 'Problemlösning',
        prompt: `En kopp kaffe med temperaturen $${tStart}^\\circ\\text{C}$ ställs i ett rum med temperaturen $${t0}^\\circ\\text{C}$. Avsvalningshastigheten beskrivs av differentialekvationen $\\dfrac{dT}{dt} = -${k}(T - ${t0})$, där $T$ är temperaturen i $^\\circ\\text{C}$ efter $t$ minuter. Bestäm $T(t)$ och beräkna efter hur många minuter temperaturen är $50^\\circ\\text{C}$.`,
        shortAnswer: `$T(t) = ${t0} + ${tStart - t0}e^{-${k}t}$; cirka $${Math.round(Math.log((tStart - t0) / (50 - t0)) / k)}$ minuter`,
        solution: `Differentialekvationen $T' + ${k}T = ${k * t0}$ har den allmänna lösningen $T(t) = C e^{-${k}t} + ${t0}$.\nVillkoret $T(0) = ${tStart}$ ger $C = ${tStart - t0}$.\nEkvationen $${t0} + ${tStart - t0}e^{-${k}t} = 50$ ger $t = \\dfrac{\\ln(${tStart - t0}/${50 - t0})}{${k}} \\approx ${Math.round(Math.log((tStart - t0) / (50 - t0)) / k)}$ min.`,
        grading:
          'E: Ställer upp korrekt funktion $T(t)$ utifrån differentialekvationen (+1 E).\nC: Löser ekvationen $T(t) = 50$ korrekt (+2 C).',
        points: { e: 1, c: 2, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'der-a-1',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Derivata och differentialekvationer',
    level: 'A',
    category: 'Problemlösning',
    generate() {
      const a = pick([2, 3, 4]);
      return {
        id: `der-a-1-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Derivata och differentialekvationer',
        level: 'A',
        category: 'Problemlösning',
        prompt: `Bestäm det exakta största värdet av funktionen $f(x) = x^2 e^{-${a}x}$ för $x \\ge 0$, och motivera med derivata att det verkligen är ett globalt maximum på intervallet.`,
        shortAnswer: `$\\dfrac{4}{${a * a}e^2}$`,
        solution: `Derivering ger $f'(x) = 2x e^{-${a}x} - ${a}x^2 e^{-${a}x} = x e^{-${a}x}(2 - ${a}x)$.\nNollställen för $f'(x)$ är $x = 0$ och $x = \\dfrac{2}{${a}}$.\nTeckenstudium visar att $f'(x) > 0$ för $0 < x < \\dfrac{2}{${a}}$ och $f'(x) < 0$ för $x > \\dfrac{2}{${a}}$.\nDärför är $x = \\dfrac{2}{${a}}$ ett globalt maximum på $x \\ge 0$ med värdet $f\\left(\\dfrac{2}{${a}}\\right) = \\dfrac{4}{${a * a}}e^{-2} = \\dfrac{4}{${a * a}e^2}$.`,
        grading:
          'E: Deriverar funktionen korrekt (+1 E).\nC: Bestämmer extrempunkten $x = \\dfrac{2}{a}$ (+1 C).\nA: Motiverar globalt maximum och anger exakt funktionsvärde (+2 A).',
        points: { e: 1, c: 1, a: 2 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'der-a-2',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Derivata och differentialekvationer',
    level: 'A',
    category: 'Resonemang',
    generate() {
      const k = pick([2, 3, 5]);
      return {
        id: `der-a-2-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Derivata och differentialekvationer',
        level: 'A',
        category: 'Resonemang',
        prompt: `Visa att funktionen $y = ${k}x e^{-x}$ är en lösning till differentialekvationen $y'' + 2y' + y = 0$.`,
        shortAnswer: 'Verifieras genom insättning av $y$, $y\'$ och $y\'\'$',
        solution: `Vi beräknar första och andra derivatan:\n$$y' = ${k}e^{-x} - ${k}xe^{-x} = ${k}(1 - x)e^{-x}$$\n$$y'' = -${k}e^{-x} - ${k}(1 - x)e^{-x} = ${k}(x - 2)e^{-x}$$\nInsättning i vänsterledet ger:\n$$\\text{VL} = ${k}(x - 2)e^{-x} + 2 \\cdot ${k}(1 - x)e^{-x} + ${k}xe^{-x} = ${k}e^{-x}(x - 2 + 2 - 2x + x) = 0 = \\text{HL}.$$`,
        grading:
          'C: Bestämmer $y\'$ och $y\'\'$ korrekt (+1 C).\nA: Genomför fullständig algebraisk förenkling till $0$ (+2 A).',
        points: { e: 0, c: 1, a: 2 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'der-a-3',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Derivata och differentialekvationer',
    level: 'A',
    category: 'Förståelse',
    generate() {
      return {
        id: `der-a-3-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Derivata och differentialekvationer',
        level: 'A',
        category: 'Förståelse',
        prompt: `En kurva ges av $y = \\dfrac{3x^2 - 1}{x^2 + 4}$. Bestäm ekvationen för kurvans horisontella asymptot och förklara utifrån uttrycket varför kurvan aldrig skär sin asymptot.`,
        shortAnswer: '$y = 3$; kurvan ligger alltid strikt under $y = 3$',
        solution: `Då $x \\to \\pm\\infty$ går $y = \\dfrac{3 - 1/x^2}{1 + 4/x^2} \\to 3$, så den horisontella asymptoten är $y = 3$.\nSkillnaden $3 - y = 3 - \\dfrac{3x^2 - 1}{x^2 + 4} = \\dfrac{13}{x^2 + 4} > 0$ för alla reella $x$, vilket visar att kurvan alltid ligger under asymptoten.`,
        grading:
          'C: Bestämmer den horisontella asymptoten $y = 3$ (+1 C).\nA: Ger ett fullständigt algebraiskt bevis för att $y < 3$ för alla $x$ (+2 A).',
        points: { e: 0, c: 1, a: 2 },
        source: 'builtin',
      };
    },
  },

  // ================= INTEGRALER & ROTATIONSVOLYMER (9 mallar) =================
  {
    id: 'int-e-1',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Integraler & rotationsvolymer',
    level: 'E',
    category: 'Standard',
    generate() {
      const a = pick([4, 6, 8]);
      return {
        id: `int-e-1-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Integraler & rotationsvolymer',
        level: 'E',
        category: 'Standard',
        prompt: `Beräkna det exakta värdet av integralen $$\\int_{0}^{\\pi/2} ${a}\\sin(2x)\\,dx.$$`,
        shortAnswer: `$${a}$`,
        solution: `En primitiv funktion till $${a}\\sin(2x)$ är $F(x) = -\\dfrac{${a}}{2}\\cos(2x)$.\n$$\\int_0^{\\pi/2} ${a}\\sin(2x)\\,dx = \\left[-\\dfrac{${a}}{2}\\cos(2x)\\right]_0^{\\pi/2} = -\\dfrac{${a}}{2}\\cos(\\pi) - \\left(-\\dfrac{${a}}{2}\\cos(0)\\right) = \\dfrac{${a}}{2} + \\dfrac{${a}}{2} = ${a}.$$`,
        grading:
          'E: Bestämmer korrekt primitiv funktion (+1 E).\nE: Beräknar integralens exakta värde (+1 E).',
        points: { e: 2, c: 0, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'int-e-2',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Integraler & rotationsvolymer',
    level: 'E',
    category: 'Standard',
    generate() {
      const a = pick([2, 3, 4]);
      const k = pick([2, 3]);
      return {
        id: `int-e-2-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Integraler & rotationsvolymer',
        level: 'E',
        category: 'Standard',
        prompt: `Beräkna exakt $$\\int_1^{e^${k}} \\dfrac{${a}}{x}\\,dx.$$`,
        shortAnswer: `$${a * k}$`,
        solution: `$$\\int_1^{e^${k}} \\dfrac{${a}}{x}\\,dx = [${a}\\ln|x|]_1^{e^${k}} = ${a}\\ln(e^${k}) - ${a}\\ln 1 = ${a} \\cdot ${k} - 0 = ${a * k}.$$`,
        grading:
          'E: Använder primitiv funktion $a\\ln|x|$ (+1 E).\nE: Förenklar logaritmerna exakt (+1 E).',
        points: { e: 2, c: 0, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'int-e-3',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Integraler & rotationsvolymer',
    level: 'E',
    category: 'Standard',
    generate() {
      const h = pick([2, 3, 4]);
      return {
        id: `int-e-3-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Integraler & rotationsvolymer',
        level: 'E',
        category: 'Standard',
        prompt: `Området som begränsas av linjen $y = 2x$, $x$-axeln och linjen $x = ${h}$ roterar ett varv kring $x$-axeln. Ställ upp en integral för rotationskroppens volym och beräkna volymen exakt.`,
        shortAnswer: `$\\dfrac{${4 * h * h * h}\\pi}{3}$ v.e.`,
        solution: `Skivmetoden ger:\n$$V = \\pi \\int_0^${h} (2x)^2\\,dx = \\pi \\int_0^${h} 4x^2\\,dx = \\pi \\left[\\dfrac{4x^3}{3}\\right]_0^${h} = \\dfrac{${4 * h * h * h}\\pi}{3}\\text{ v.e.}$$`,
        grading:
          'E: Ställer upp korrekt rotationsintegral $\\pi\\int_0^h (2x)^2\\,dx$ (+1 E).\nE: Beräknar volymen exakt (+1 E).',
        points: { e: 2, c: 0, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'int-c-1',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Integraler & rotationsvolymer',
    level: 'C',
    category: 'Standard',
    generate() {
      const a = pick([2, 3, 4]);
      const b = pick([2, 3, 4]);
      return {
        id: `int-c-1-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Integraler & rotationsvolymer',
        level: 'C',
        category: 'Standard',
        prompt: `Området som begränsas av kurvan $y = \\dfrac{${a}}{\\sqrt{x}}$, $x$-axeln samt linjerna $x = 1$ och $x = ${b}$ roterar ett varv kring $x$-axeln. Beräkna exakt volymen av den rotationskropp som bildas.`,
        shortAnswer: `$${a * a}\\pi \\ln ${b}$ v.e.`,
        solution: `Skivmetoden ger:\n$$V = \\pi \\int_1^${b} \\left(\\dfrac{${a}}{\\sqrt{x}}\\right)^2\\,dx = \\pi \\int_1^${b} \\dfrac{${a * a}}{x}\\,dx = ${a * a}\\pi [\\ln|x|]_1^${b} = ${a * a}\\pi \\ln ${b}\\text{ v.e.}$$`,
        grading:
          'E: Ställer upp rotationsintegralen med kvadrerad funktion (+1 E).\nC: Förenklar integranden och bestämmer korrekt primitiv funktion med $\\ln|x|$ (+1 C).\nC: Anger exakt volym (+1 C).',
        points: { e: 1, c: 2, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'int-c-2',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Integraler & rotationsvolymer',
    level: 'C',
    category: 'Standard',
    generate() {
      const k = pick([2, 3, 4]);
      return {
        id: `int-c-2-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Integraler & rotationsvolymer',
        level: 'C',
        category: 'Standard',
        prompt: `Beräkna det exakta värdet av arean av det område som begränsas av kurvan $y = e^x$, linjen $y = 1$ samt linjen $x = \\ln ${k}$.`,
        shortAnswer: `$${k - 1} - \\ln ${k}$ a.e.`,
        solution: `Kurvorna skär varandra då $e^x = 1 \\Leftrightarrow x = 0$. För $0 \\le x \\le \\ln ${k}$ gäller $e^x \\ge 1$.\n$$A = \\int_0^{\\ln ${k}} (e^x - 1)\\,dx = [e^x - x]_0^{\\ln ${k}} = (${k} - \\ln ${k}) - (1 - 0) = ${k - 1} - \\ln ${k}\\text{ a.e.}$$`,
        grading:
          'E: Bestämmer undre integrationsgränsen $x = 0$ (+1 E).\nC: Ställer upp och beräknar integralen exakt (+2 C).',
        points: { e: 1, c: 2, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'int-c-3',
    course: COURSE_4,
    part: 'Delprov B',
    topic: 'Integraler & rotationsvolymer',
    level: 'C',
    category: 'Problemlösning',
    generate() {
      return {
        id: `int-c-3-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov B',
        topic: 'Integraler & rotationsvolymer',
        level: 'C',
        category: 'Problemlösning',
        prompt: `Bestäm konstanten $a > 0$ så att integralen $$\\int_0^a (2x - e^{-x})\\,dx = 0.$$ Svara med två decimaler.`,
        shortAnswer: '$a \\approx 0{,}77$',
        solution: `Primitiv funktion ger $[x^2 + e^{-x}]_0^a = a^2 + e^{-a} - 1 = 0$.\nMed digitalt verktyg löses $a^2 + e^{-a} = 1$ för $a > 0$, vilket ger $a \\approx 0{,}77$.`,
        grading:
          'E: Bestämmer korrekt primitiv funktion och ställer upp ekvationen (+1 E).\nC: Löser ekvationen numeriskt och väljer rätt positiv rot (+1 C).',
        points: { e: 1, c: 1, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'int-a-1',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Integraler & rotationsvolymer',
    level: 'A',
    category: 'Förståelse',
    generate() {
      return {
        id: `int-a-1-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Integraler & rotationsvolymer',
        level: 'A',
        category: 'Förståelse',
        prompt: `Området som begränsas av kurvorna $y = \\sqrt{x}$ och $y = x$ roterar ett varv kring $x$-axeln.\na) Beräkna exakt volymen av den rotationskropp som bildas.\nb) En elev ställer upp integralen $V = \\pi \\displaystyle\\int_0^1 (\\sqrt{x} - x)^2\\,dx$. Förklara geometriskt varför elevens uttryck ger fel volym.`,
        shortAnswer: 'a) $\\dfrac{\\pi}{6}$ v.e.  b) Skillnaden mellan två skivor är $\\pi(R^2 - r^2)$, inte $\\pi(R - r)^2$.',
        solution: `a) Kurvorna skär varandra i $x = 0$ och $x = 1$, med $\\sqrt{x} \\ge x$ på $[0, 1]$.\n$$V = \\pi \\int_0^1 \\left((\\sqrt{x})^2 - x^2\\right)\\,dx = \\pi \\int_0^1 (x - x^2)\\,dx = \\pi \\left[\\dfrac{x^2}{2} - \\dfrac{x^3}{3}\\right]_0^1 = \\dfrac{\\pi}{6}\\text{ v.e.}$$\nb) En tvärsnittsring med ytterradie $R = \\sqrt{x}$ och innerradie $r = x$ har arean $\\pi R^2 - \\pi r^2 = \\pi(R^2 - r^2)$. Elevens uttryck $\\pi(R - r)^2$ beräknar volymen av en helt annan kropp med radien $R - r$, vilket saknar det hålrum som bildas inuti.`,
        grading:
          'E: Bestämmer skärningspunkterna $x = 0$ och $x = 1$ (+1 E).\nC: Beräknar korrekt volym genom att subtrahera volymerna (+1 C).\nA: Ger en tydlig geometrisk förklaring till skillnaden mellan $\\pi(R^2 - r^2)$ och $\\pi(R - r)^2$ (+2 A).',
        points: { e: 1, c: 1, a: 2 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'int-a-2',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Integraler & rotationsvolymer',
    level: 'A',
    category: 'Resonemang',
    generate() {
      const a = pick([3, 5, 7]);
      return {
        id: `int-a-2-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Integraler & rotationsvolymer',
        level: 'A',
        category: 'Resonemang',
        prompt: `Utan att räkna ut primitiva funktioner, bestäm det exakta värdet av integralen $$\\int_{-\\pi}^{\\pi} ${a}\\sin x\\,dx$$ och motivera ditt svar med hjälp av funktionens grafiska egenskaper.`,
        shortAnswer: '$0$',
        solution: `Funktionen $f(x) = ${a}\\sin x$ är udda, det vill säga $f(-x) = -f(x)$, vilket innebär att grafen är punktsymmetrisk kring origo.\nPå intervallet $[0, \\pi]$ ligger grafen ovanför $x$-axeln med samma area som den ligger under $x$-axeln på $[-\\pi, 0]$.\nDärför tar de positiva och negativa bidragen ut varandra exakt, så integralens värde är $0$.`,
        grading:
          'C: Anger korrekt värde $0$ (+1 C).\nA: Ger ett fullständigt grafiskt/symmetriresonemang kring udda funktion på symmetriskt intervall (+2 A).',
        points: { e: 0, c: 1, a: 2 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'int-a-3',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Integraler & rotationsvolymer',
    level: 'A',
    category: 'Problemlösning',
    generate() {
      const r = pick([3, 4, 5]);
      return {
        id: `int-a-3-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Integraler & rotationsvolymer',
        level: 'A',
        category: 'Problemlösning',
        prompt: `Härled formeln för volymen av ett klot med radien $R = ${r}$ genom att låta halvcirkeln $y = \\sqrt{${r * r} - x^2}$ ($-${r} \\le x \\le ${r}$) rotera ett varv kring $x$-axeln.`,
        shortAnswer: `$\\dfrac{${4 * r * r * r}\\pi}{3}$ v.e.`,
        solution: `Skivmetoden ger:\n$$V = \\pi \\int_{-${r}}^${r} \\left(\\sqrt{${r * r} - x^2}\\right)^2\\,dx = \\pi \\int_{-${r}}^${r} (${r * r} - x^2)\\,dx = \\pi \\left[${r * r}x - \\dfrac{x^3}{3}\\right]_{-${r}}^${r}$$\n$$= \\pi \\left(\\left(${r * r * r} - \\dfrac{${r * r * r}}{3}\\right) - \\left(-${r * r * r} + \\dfrac{${r * r * r}}{3}\\right)\\right) = \\dfrac{${4 * r * r * r}\\pi}{3}\\text{ v.e.}$$`,
        grading:
          'C: Ställer upp korrekt rotationsintegral med gränserna $-R$ och $R$ (+1 C).\nA: Genomför integrationen och teckenhanteringen helt utan fel (+2 A).',
        points: { e: 0, c: 1, a: 2 },
        source: 'builtin',
      };
    },
  },

  // ================= KOMPLEXA TAL & POLYNOMEKVATIONER (9 mallar) =================
  {
    id: 'komp-e-1',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Komplexa tal & polynomekvationer',
    level: 'E',
    category: 'Standard',
    generate() {
      const a = pick([3, 4]);
      const b = pick([4, 3]);
      return {
        id: `komp-e-1-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Komplexa tal & polynomekvationer',
        level: 'E',
        category: 'Standard',
        prompt: `Låt $z = ${a} - ${b}i$. Bestäm $\\bar{z}$, $|z|$ samt produkten $z \\cdot \\bar{z}$.`,
        shortAnswer: `$\\bar{z} = ${a} + ${b}i$, $|z| = 5$, $z \\cdot \\bar{z} = 25$`,
        solution: `- Konjugatet: $\\bar{z} = ${a} + ${b}i$\n- Absolutbeloppet: $|z| = \\sqrt{${a}^2 + (-${b})^2} = \\sqrt{${a * a + b * b}} = 5$\n- Produkten: $z \\cdot \\bar{z} = (${a} - ${b}i)(${a} + ${b}i) = ${a * a} - (${b}i)^2 = ${a * a} + ${b * b} = 25$.`,
        grading:
          'E: Bestämmer konjugat och absolutbelopp korrekt (+1 E).\nE: Beräknar produkten $z \\cdot \\bar{z}$ korrekt (+1 E).',
        points: { e: 2, c: 0, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'komp-e-2',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Komplexa tal & polynomekvationer',
    level: 'E',
    category: 'Standard',
    generate() {
      const p = pick([4, 6]);
      const q = pick([13, 25]);
      const half = p / 2;
      const underRoot = q - half * half;
      const root = Math.round(Math.sqrt(underRoot));
      return {
        id: `komp-e-2-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Komplexa tal & polynomekvationer',
        level: 'E',
        category: 'Standard',
        prompt: `Lös andragradsekvationen $z^2 - ${p}z + ${q} = 0$ fullständigt.`,
        shortAnswer: `$z = ${half} \\pm ${root}i$`,
        solution: `Pq-formeln ger:\n$$z = ${half} \\pm \\sqrt{${half}^2 - ${q}} = ${half} \\pm \\sqrt{${half * half - q}} = ${half} \\pm ${root}i.$$`,
        grading:
          'E: Tillämpar pq-formeln korrekt (+1 E).\nE: Uttrycker rötterna med imaginära enheten $i$ (+1 E).',
        points: { e: 2, c: 0, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'komp-c-1',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Komplexa tal & polynomekvationer',
    level: 'C',
    category: 'Standard',
    generate() {
      const a = pick([2, 3]);
      return {
        id: `komp-c-1-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Komplexa tal & polynomekvationer',
        level: 'C',
        category: 'Standard',
        prompt: `Skriv det komplexa talet $z = -${a} + ${a}i$ på polär form $z = r(\\cos v + i\\sin v)$ med $0 \\le v < 2\\pi$.`,
        shortAnswer: `$z = ${a}\\sqrt{2}\\left(\\cos \\dfrac{3\\pi}{4} + i\\sin \\dfrac{3\\pi}{4}\\right)$`,
        solution: `Absolutbeloppet är $r = \\sqrt{(-${a})^2 + ${a}^2} = ${a}\\sqrt{2}$.\nTalet ligger i andra kvadranten ($\\text{Re}(z) < 0, \\text{Im}(z) > 0$) med referensvinkeln $\\dfrac{\\pi}{4}$, vilket ger argumentet $v = \\pi - \\dfrac{\\pi}{4} = \\dfrac{3\\pi}{4}$.\nAlltså är $z = ${a}\\sqrt{2}\\left(\\cos \\dfrac{3\\pi}{4} + i\\sin \\dfrac{3\\pi}{4}\\right)$.`,
        grading:
          'E: Beräknar absolutbeloppet $r$ korrekt (+1 E).\nC: Bestämmer argumentet i rätt kvadrant och skriver talet på polär form (+1 C).',
        points: { e: 1, c: 1, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'komp-c-2',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Komplexa tal & polynomekvationer',
    level: 'C',
    category: 'Standard',
    generate() {
      const n = pick([6, 8]);
      return {
        id: `komp-c-2-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Komplexa tal & polynomekvationer',
        level: 'C',
        category: 'Standard',
        prompt: `Använd de Moivres formel för att beräkna $(1 + i)^${n}$ på rektangulär form $a + bi$.`,
        shortAnswer: n === 6 ? '$-8i$' : '$16$',
        solution: `På polär form är $1 + i = \\sqrt{2}\\left(\\cos\\dfrac{\\pi}{4} + i\\sin\\dfrac{\\pi}{4}\\right)$.\nde Moivres formel ger:\n$$(1 + i)^${n} = (\\sqrt{2})^${n}\\left(\\cos\\dfrac{${n}\\pi}{4} + i\\sin\\dfrac{${n}\\pi}{4}\\right) = ${Math.pow(2, n / 2)}\\left(\\cos\\dfrac{${n / 2}\\pi}{2} + i\\sin\\dfrac{${n / 2}\\pi}{2}\\right) = ${n === 6 ? '-8i' : '16'}.$$`,
        grading:
          'E: Skriver $1 + i$ på polär form (+1 E).\nC: Tillämpar de Moivres formel och omvandlar tillbaka till rektangulär form (+2 C).',
        points: { e: 1, c: 2, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'komp-c-3',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Komplexa tal & polynomekvationer',
    level: 'C',
    category: 'Standard',
    generate() {
      return {
        id: `komp-c-3-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Komplexa tal & polynomekvationer',
        level: 'C',
        category: 'Standard',
        prompt: `Tredjegradsekvationen $z^3 - 3z^2 + 4z - 2 = 0$ har roten $z_1 = 1$. Bestäm ekvationens övriga två rötter.`,
        shortAnswer: '$z_2 = 1 + i$, $z_3 = 1 - i$',
        solution: `Eftersom $z_1 = 1$ är en rot är $(z - 1)$ en faktor i polynomet.\nPolynomdivision ger $z^3 - 3z^2 + 4z - 2 = (z - 1)(z^2 - 2z + 2)$.\nEkvationen $z^2 - 2z + 2 = 0$ löses med pq-formeln: $z = 1 \\pm \\sqrt{1 - 2} = 1 \\pm i$.`,
        grading:
          'E: Faktoriserar ut $(z - 1)$ med polynomdivision eller ansats (+1 E).\nC: Bestämmer båda de komplexa rötterna korrekt (+2 C).',
        points: { e: 1, c: 2, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'komp-c-4',
    course: COURSE_4,
    part: 'Delprov B',
    topic: 'Komplexa tal & polynomekvationer',
    level: 'C',
    category: 'Problemlösning',
    generate() {
      return {
        id: `komp-c-4-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov B',
        topic: 'Komplexa tal & polynomekvationer',
        level: 'C',
        category: 'Problemlösning',
        prompt: `Polynomet $P(z) = z^3 - 4z^2 + 9z - 10$ har ett reellt nollställe. Använd digitalt verktyg för att hitta det reella nollstället och bestäm sedan samtliga komplexa rötter till ekvationen $P(z) = 0$ exakt.`,
        shortAnswer: '$z_1 = 2$, $z_2 = 1 + 2i$, $z_3 = 1 - 2i$',
        solution: `Med grafritare eller tabell avläses det reella nollstället $z_1 = 2$ (ty $2^3 - 4\\cdot 2^2 + 9\\cdot 2 - 10 = 8 - 16 + 18 - 10 = 0$).\nPolynomdivision med $(z - 2)$ ger $P(z) = (z - 2)(z^2 - 2z + 5)$.\nAndragradsekvationen $z^2 - 2z + 5 = 0$ ger $z = 1 \\pm \\sqrt{1 - 5} = 1 \\pm 2i$.`,
        grading:
          'E: Bestämmer det reella nollstället $z_1 = 2$ (+1 E).\nC: Faktoriserar ut $(z - 2)$ och bestämmer båda de komplexa rötterna exakt (+2 C).',
        points: { e: 1, c: 2, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'komp-a-1',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Komplexa tal & polynomekvationer',
    level: 'A',
    category: 'Standard',
    generate() {
      const r = pick([2, 3]);
      return {
        id: `komp-a-1-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Komplexa tal & polynomekvationer',
        level: 'A',
        category: 'Standard',
        prompt: `Lös ekvationen $z^3 = ${r * r * r}i$ och svara på polär form med $0 \\le v < 2\\pi$.`,
        shortAnswer: `$z_1 = ${r}\\left(\\cos\\dfrac{\\pi}{6} + i\\sin\\dfrac{\\pi}{6}\\right)$, $z_2 = ${r}\\left(\\cos\\dfrac{5\\pi}{6} + i\\sin\\dfrac{5\\pi}{6}\\right)$, $z_3 = ${r}\\left(\\cos\\dfrac{3\\pi}{2} + i\\sin\\dfrac{3\\pi}{2}\\right)$`,
        solution: `Sätt $z = \\rho(\\cos v + i\\sin v)$ och skriv högerledet som $${r * r * r}\\left(\\cos\\dfrac{\\pi}{2} + i\\sin\\dfrac{\\pi}{2}\\right)$.\nde Moivres formel ger $\\rho^3 = ${r * r * r} \\Rightarrow \\rho = ${r}$ samt $3v = \\dfrac{\\pi}{2} + n \\cdot 2\\pi \\Rightarrow v = \\dfrac{\\pi}{6} + n \\cdot \\dfrac{2\\pi}{3}$.\nFör $n = 0, 1, 2$ erhålls vinklarna $\\dfrac{\\pi}{6}$, $\\dfrac{5\\pi}{6}$ och $\\dfrac{3\\pi}{2}$.`,
        grading:
          'C: Bestämmer beloppet $\\rho = r$ och en korrekt rot (+1 C).\nA: Anger samtliga tre rötter på polär form inom intervallet (+2 A).',
        points: { e: 0, c: 1, a: 2 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'komp-a-2',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Komplexa tal & polynomekvationer',
    level: 'A',
    category: 'Resonemang',
    generate() {
      return {
        id: `komp-a-2-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Komplexa tal & polynomekvationer',
        level: 'A',
        category: 'Resonemang',
        prompt: `Fjärdegradspolynomet $P(z) = z^4 + az^3 + bz^2 + cz + d$ har reella koefficienter och nollställena $z_1 = 2 + i$ och $z_2 = 1 - 3i$. Bestäm konstanten $d$.`,
        shortAnswer: '$d = 50$',
        solution: `Eftersom polynomet har reella koefficienter uppträder komplexa rötter i konjugatpar.\nDe fyra nollställena är därför $z_1 = 2 + i$, $\\bar{z}_1 = 2 - i$, $z_2 = 1 - 3i$ och $\\bar{z}_2 = 1 + 3i$.\nPolynomet kan skrivas $P(z) = (z - z_1)(z - \\bar{z}_1)(z - z_2)(z - \\bar{z}_2)$, vilket ger konstanttermen:\n$$d = P(0) = |z_1|^2 \\cdot |z_2|^2 = (2^2 + 1^2)(1^2 + (-3)^2) = 5 \\cdot 10 = 50.$$`,
        grading:
          'C: Inser att konjugaten $2 - i$ och $1 + 3i$ också är nollställen (+1 C).\nA: Bestämmer $d$ genom multiplikation av faktorerna eller modulerna (+2 A).',
        points: { e: 0, c: 1, a: 2 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'komp-a-3',
    course: COURSE_4,
    part: 'Delprov A',
    topic: 'Komplexa tal & polynomekvationer',
    level: 'A',
    category: 'Förståelse',
    generate() {
      const r = pick([3, 4, 5]);
      return {
        id: `komp-a-3-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course: COURSE_4,
        part: 'Delprov A',
        topic: 'Komplexa tal & polynomekvationer',
        level: 'A',
        category: 'Förståelse',
        prompt: `Beskriv geometriskt i det komplexa talplanet vilka tal $z$ som uppfyller villkoren $|z - 2i| \\le ${r}$ och $\\text{Im}(z) \\ge 2$, samt beräkna arean av detta område exakt.`,
        shortAnswer: `En övre halvcirkelskiva med medelpunkt $(0, 2)$ och radie $${r}$; area $\\dfrac{${r * r}\\pi}{2}$ a.e.`,
        solution: `Villkoret $|z - 2i| \\le ${r}$ beskriver en cirkelskiva med medelpunkt i $z_0 = 2i$, dvs. $(0, 2)$, och radien $${r}$.\nVillkoret $\\text{Im}(z) \\ge 2$ begränsar mängden till punkter på eller ovanför den horisontella linjen genom medelpunkten.\nOmrådet är alltså en halvcirkelskiva med arean $A = \\dfrac{\\pi \\cdot ${r}^2}{2} = \\dfrac{${r * r}\\pi}{2}\\text{ a.e.}$`,
        grading:
          'C: Identifierar cirkeln med medelpunkt $2i$ och radie $r$ (+1 C).\nA: Tolkar olikheten $\\text{Im}(z) \\ge 2$ korrekt som halvcirkel och beräknar arean exakt (+2 A).',
        points: { e: 0, c: 1, a: 2 },
        source: 'builtin',
      };
    },
  },

  // =========================================================================
  // MATEMATIK – FÖRDJUPNING / 5 (8 mallar)
  // =========================================================================
  {
    id: 'ma5-disk-e-1',
    course: COURSE_5,
    part: 'Delprov A',
    topic: T5_DISK,
    level: 'E',
    category: 'Standard',
    generate() {
      const cfg = pick([
        { n: 8, k: 3, ans: 56 },
        { n: 9, k: 3, ans: 84 },
        { n: 10, k: 3, ans: 120 },
      ]);
      return {
        id: uid('ma5-disk-e-1'),
        course: COURSE_5,
        part: 'Delprov A',
        topic: T5_DISK,
        level: 'E',
        category: 'Standard',
        prompt: `En elevrådsstyrelse består av $${cfg.n}$ ledamöter. På hur många olika sätt kan man välja ut en arbetsgrupp om $${cfg.k}$ personer ur styrelsen?`,
        shortAnswer: `$${cfg.ans}$ sätt`,
        solution: `Eftersom ordningen i arbetsgruppen inte spelar någon roll används kombinationer:\n$$\\binom{${cfg.n}}{${cfg.k}} = \\dfrac{${cfg.n}!}{${cfg.k}! \\cdot ${cfg.n - cfg.k}!} = \\dfrac{${cfg.n} \\cdot ${cfg.n - 1} \\cdot ${cfg.n - 2}}{3 \\cdot 2 \\cdot 1} = ${cfg.ans}.$$`,
        grading:
          'E: Ställer upp kombinationsuttrycket korrekt (+1 E).\nE: Beräknar antalet val korrekt (+1 E).',
        points: { e: 2, c: 0, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma5-disk-c-1',
    course: COURSE_5,
    part: 'Delprov A',
    topic: T5_DISK,
    level: 'C',
    category: 'Standard',
    generate() {
      const exp = pick([100, 202, 250]);
      const rem = exp % 6;
      const pow3 = Math.pow(3, rem);
      const ans = pow3 % 7;
      return {
        id: uid('ma5-disk-c-1'),
        course: COURSE_5,
        part: 'Delprov A',
        topic: T5_DISK,
        level: 'C',
        category: 'Standard',
        prompt: `Bestäm resten då $3^{${exp}}$ divideras med $7$ med hjälp av kongruensräkning.`,
        shortAnswer: `$${ans}$`,
        solution: `Vi undersöker potenser av $3$ modulo $7$: $3^3 = 27 \\equiv -1 \\pmod 7$, vilket ger $3^6 \\equiv (-1)^2 = 1 \\pmod 7$.\nEftersom $${exp} = ${Math.floor(exp / 6)} \\cdot 6 + ${rem}$ gäller:\n$$3^{${exp}} = (3^6)^{${Math.floor(exp / 6)}} \\cdot 3^${rem} \\equiv 1^{${Math.floor(exp / 6)}} \\cdot ${pow3} \\equiv ${ans} \\pmod 7.$$`,
        grading:
          'E: Hittar en användbar kongruens som 3³ ≡ -1 eller 3⁶ ≡ 1 (mod 7) (+1 E).\nC: Beräknar resten korrekt med kongruensräkning (+1 C).',
        points: { e: 1, c: 1, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma5-disk-a-1',
    course: COURSE_5,
    part: 'Delprov A',
    topic: T5_DISK,
    level: 'A',
    category: 'Problemlösning',
    generate() {
      return {
        id: uid('ma5-disk-a-1'),
        course: COURSE_5,
        part: 'Delprov A',
        topic: T5_DISK,
        level: 'A',
        category: 'Problemlösning',
        prompt: `Bestäm samtliga heltalslösningar $(x, y)$ till den diofantiska ekvationen $$17x + 11y = 1.$$`,
        shortAnswer: `$x = 2 + 11n$, $y = -3 - 17n$ ($n \\in \\mathbb{Z}$)`,
        solution: `Euklides algoritm ger:\n$17 = 1 \\cdot 11 + 6$\n$11 = 1 \\cdot 6 + 5$\n$6 = 1 \\cdot 5 + 1$.\nBaklängessubstitution ger:\n$1 = 6 - 5 = 6 - (11 - 6) = 2 \\cdot 6 - 11 = 2(17 - 11) - 11 = 2 \\cdot 17 - 3 \\cdot 11$.\nPartikulärlösningen är $(x_0, y_0) = (2, -3)$, och den allmänna heltalslösningen blir $x = 2 + 11n$, $y = -3 - 17n$ ($n \\in \\mathbb{Z}$).`,
        grading:
          'C: Hittar en korrekt partikulärlösning med Euklides algoritm (+1 C).\nA: Anger samtliga heltalslösningar korrekt med parameter n ∈ Z (+2 A).',
        points: { e: 0, c: 1, a: 2 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma5-seq-e-1',
    course: COURSE_5,
    part: 'Delprov A',
    topic: T5_SEQ,
    level: 'E',
    category: 'Standard',
    generate() {
      const a1 = pick([4, 7, 10]);
      const d = pick([3, 5, 6]);
      const n = pick([20, 24, 30]);
      const an = a1 + (n - 1) * d;
      const sn = (n * (a1 + an)) / 2;
      return {
        id: uid('ma5-seq-e-1'),
        course: COURSE_5,
        part: 'Delprov A',
        topic: T5_SEQ,
        level: 'E',
        category: 'Standard',
        prompt: `En aritmetisk talföljd har det första elementet $a_1 = ${a1}$ och differensen $d = ${d}$. Beräkna det $${n}$:e elementet $a_{${n}}$ samt summan $S_{${n}}$ av de $${n}$ första elementen.`,
        shortAnswer: `$a_{${n}} = ${an}$, $S_{${n}} = ${sn}$`,
        solution: `- Det $${n}$:e elementet: $a_{${n}} = ${a1} + (${n} - 1) \\cdot ${d} = ${an}$.\n- Aritmetisk summa: $S_{${n}} = \\dfrac{${n}(${a1} + ${an})}{2} = ${sn}$.`,
        grading:
          'E: Beräknar elementet an korrekt (+1 E).\nE: Beräknar summan Sn korrekt (+1 E).',
        points: { e: 2, c: 0, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma5-seq-c-1',
    course: COURSE_5,
    part: 'Delprov A',
    topic: T5_SEQ,
    level: 'C',
    category: 'Standard',
    generate() {
      const a1 = pick([3, 5]);
      const n = pick([8, 10]);
      const sn = a1 * (Math.pow(2, n) - 1);
      return {
        id: uid('ma5-seq-c-1'),
        course: COURSE_5,
        part: 'Delprov A',
        topic: T5_SEQ,
        level: 'C',
        category: 'Standard',
        prompt: `Beräkna den geometriska summan $$\\sum_{k=1}^{${n}} ${a1} \\cdot 2^{k-1}.$$`,
        shortAnswer: `$${sn}$`,
        solution: `Talföljden är geometrisk med $a_1 = ${a1}$, kvoten $k = 2$ och $n = ${n}$ termer:\n$$S_{${n}} = \\dfrac{${a1}(2^{${n}} - 1)}{2 - 1} = ${a1}(${Math.pow(2, n)} - 1) = ${sn}.$$`,
        grading:
          'E: Identifierar första term, kvot och antal termer (+1 E).\nC: Beräknar den geometriska summan exakt (+1 C).',
        points: { e: 1, c: 1, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma5-seq-a-1',
    course: COURSE_5,
    part: 'Delprov A',
    topic: T5_SEQ,
    level: 'A',
    category: 'Resonemang',
    generate() {
      return {
        id: uid('ma5-seq-a-1'),
        course: COURSE_5,
        part: 'Delprov A',
        topic: T5_SEQ,
        level: 'A',
        category: 'Resonemang',
        prompt: `Bevisa med matematisk induktion att $$\\sum_{k=1}^{n} (2k - 1) = n^2$$ gäller för alla positiva heltal $n \\ge 1$.`,
        shortAnswer: 'Induktionsbevis i tre steg (basfall, antagande, induktionssteg)',
        solution: `1) **Basfall ($n = 1$):** $\\text{VL} = 2(1) - 1 = 1$ och $\\text{HL} = 1^2 = 1$, så påståendet stämmer för $n = 1$.\n2) **Induktionsantagande:** Antag att $\\sum_{k=1}^{p} (2k - 1) = p^2$ för ett visst heltal $p \\ge 1$.\n3) **Induktionssteg ($n = p + 1$):**\n$$\\sum_{k=1}^{p+1} (2k - 1) = \\sum_{k=1}^{p} (2k - 1) + (2(p + 1) - 1) = p^2 + 2p + 1 = (p + 1)^2.$$\nEnligt induktionsprincipen gäller likheten för alla heltal $n \\ge 1$.`,
        grading:
          'C: Visar basfallet och formulerar induktionsantagandet (+1 C).\nA: Genomför induktionssteget algebraiskt och drar fullständig slutsats (+2 A).',
        points: { e: 0, c: 1, a: 2 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma5-de-c-1',
    course: COURSE_5,
    part: 'Delprov A',
    topic: T5_DE,
    level: 'C',
    category: 'Standard',
    generate() {
      const a = pick([2, 3]);
      const part = pick([4, 5, 6]);
      const b = a * part;
      const y0 = pick([10, 12, 15]);
      return {
        id: uid('ma5-de-c-1'),
        course: COURSE_5,
        part: 'Delprov A',
        topic: T5_DE,
        level: 'C',
        category: 'Standard',
        prompt: `Lös differentialekvationen $y' + ${a}y = ${b}$ med begynnelsevillkoret $y(0) = ${y0}$.`,
        shortAnswer: `$y = ${y0 - part}e^{-${a}x} + ${part}$`,
        solution: `Homogena lösningen är $y_h = Ce^{-${a}x}$ och en partikulärlösning är konstanten $y_p = \\dfrac{${b}}{${a}} = ${part}$.\nAllmän lösning: $y = Ce^{-${a}x} + ${part}$.\nVillkoret $y(0) = ${y0}$ ger $C + ${part} = ${y0} \\Rightarrow C = ${y0 - part}$, så $y = ${y0 - part}e^{-${a}x} + ${part}$.`,
        grading:
          'E: Bestämmer allmän lösning y = Ce^(-ax) + b/a (+1 E).\nC: Bestämmer konstanten C med begynnelsevillkoret (+1 C).',
        points: { e: 1, c: 1, a: 0 },
        source: 'builtin',
      };
    },
  },
  {
    id: 'ma5-de-a-1',
    course: COURSE_5,
    part: 'Delprov B',
    topic: T5_DE,
    level: 'A',
    category: 'Förståelse',
    generate() {
      const cap = pick([200, 400]);
      const k = 0.02;
      const halfCap = cap / 2;
      const maxRate = k * halfCap * (cap - halfCap);
      return {
        id: uid('ma5-de-a-1'),
        course: COURSE_5,
        part: 'Delprov B',
        topic: T5_DE,
        level: 'A',
        category: 'Förståelse',
        prompt: `Antalet fiskar $y$ i en insjö efter $t$ år följer den logistiska differentialekvationen $$\\dfrac{dy}{dt} = 0{,}02y(${cap} - y), \\quad y(0) = 20.$$\na) Vilka jämviktslösningar har differentialekvationen och vilket värde närmar sig $y(t)$ då $t \\to \\infty$?\nb) Vid vilket antal fiskar växer populationen som snabbast, och hur stor är den maximala tillväxthastigheten i fiskar per år? Motivera.`,
        shortAnswer: `a) Jämvikter $y = 0$ och $y = ${cap}$; närmar sig $${cap}$  b) Vid $y = ${halfCap}$ med $${maxRate}$ fiskar/år`,
        solution: `a) Jämviktslösningar ges av $\\dfrac{dy}{dt} = 0 \\Leftrightarrow y = 0$ eller $y = ${cap}$. Eftersom $0 < y(0) < ${cap}$ är $\\dfrac{dy}{dt} > 0$, så populationen växer mot bärkraften $y = ${cap}$.\nb) Tillväxthastigheten $f(y) = 0{,}02y(${cap} - y)$ är en andragradsfunktion med nollställen i $y = 0$ och $y = ${cap}$. Dess maximum ligger på symmetrilinjen $y = ${halfCap}$, där $\\left(\\dfrac{dy}{dt}\\right)_{\\max} = 0{,}02 \\cdot ${halfCap} \\cdot ${halfCap} = ${maxRate}$ fiskar/år.`,
        grading:
          'C: Anger båda jämviktslösningarna och gränsvärdet då t → ∞ (+1 C).\nA: Bestämmer inflektionsnivån y = cap/2 och beräknar maximal tillväxthastighet med tydlig motivering (+2 A).',
        points: { e: 0, c: 1, a: 2 },
        source: 'builtin',
      };
    },
  },
];

const EXCLUDED_FOR_2B = new Set(['ma2c-geo-c-1']);
const EXCLUDED_FOR_FORTS_1B = new Set([
  'ma3c-alg-c-1',
  'ma3c-trig-e-1',
  'ma3c-trig-c-1',
  'ma3c-trig-a-1',
]);

function getTemplatesForCourse(course: CourseName): TaskTemplate[] {
  if (course === 'Matematik – nivå 1b') {
    return TASK_TEMPLATES.filter((t) => t.course === COURSE_1C);
  }
  if (course === 'Matematik – nivå 2b') {
    return TASK_TEMPLATES.filter(
      (t) => t.course === COURSE_2C && !EXCLUDED_FOR_2B.has(t.id)
    );
  }
  if (course === 'Matematik – fortsättning nivå 1b') {
    return TASK_TEMPLATES.filter(
      (t) => t.course === COURSE_3C && !EXCLUDED_FOR_FORTS_1B.has(t.id)
    );
  }
  return TASK_TEMPLATES.filter((t) => t.course === course);
}

export function getBuiltinTemplateCountForCourse(course: CourseName): number {
  return getTemplatesForCourse(course).length;
}

export function generatePracticeTasks(options: {
  count: number;
  part: ExamPart | 'Alla';
  topic: TopicArea | 'Alla';
  level: GradeLevel | 'Alla';
  sharedTasks: MathTask[];
  sourceFilter: 'all' | 'shared' | 'builtin';
  calculatorAllowed?: boolean;
  course?: CourseName;
}): MathTask[] {
  const {
    count,
    part,
    topic,
    level,
    sharedTasks,
    sourceFilter,
    calculatorAllowed,
    course,
  } = options;

  const targetCourse: CourseName =
    course ?? sharedTasks[0]?.course ?? DEFAULT_COURSE;

  const filteredShared =
    sourceFilter === 'builtin'
      ? []
      : sharedTasks.filter(
          (t) =>
            (part === 'Alla' || t.part === part) &&
            (topic === 'Alla' || t.topic === topic) &&
            (level === 'Alla' || t.level === level) &&
            (typeof calculatorAllowed !== 'boolean' ||
              isCalculatorAllowed(t) === calculatorAllowed)
        );

        const filteredTemplates =
        sourceFilter === 'shared'
          ? []
          : getTemplatesForCourse(targetCourse).filter(
              (t) =>
                (part === 'Alla' || t.part === part) &&
                (topic === 'Alla' || t.topic === topic) &&
                (level === 'Alla' || t.level === level) &&
                (typeof calculatorAllowed !== 'boolean' ||
                  isCalculatorAllowed({ part: t.part } as MathTask) ===
                    calculatorAllowed)
            );

  const result: MathTask[] = [];
  const shuffledShared = [...filteredShared].sort(() => Math.random() - 0.5);

  const sharedToTake =
    sourceFilter === 'shared'
      ? shuffledShared.slice(0, count)
      : shuffledShared.slice(
          0,
          Math.min(shuffledShared.length, Math.ceil(count / 2))
        );

  result.push(...sharedToTake);

  while (result.length < count && filteredTemplates.length > 0) {
    const tpl = pick(filteredTemplates);
    const generated = tpl.generate();
    result.push({
      ...generated,
      course: targetCourse,
      calculatorAllowed: isCalculatorAllowed(generated),
    });
  }

  return result.slice(0, count);
}