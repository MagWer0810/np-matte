import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  PenTool,
  FileText,
  Eye,
  Upload,
  Copy,
  Check,
  AlertTriangle,
  CheckCircle2,
  PlusCircle,
  Shapes,
  RotateCcw,
  ExternalLink,
  ClipboardPaste,
  Download,
  HelpCircle,
  EyeOff,
} from 'lucide-react';
import {
  COURSE_CATALOG,
  getTopicDisplayLabel,
  taskMatchesCourse,
  type CourseName,
  type ExamPart,
  type MathTask,
} from '../types';
import {
  buildAiPromptTemplate,
  normalizeTask,
  parseMarkdownTasks,
} from '../lib/taskParser';
import { getSubtopicsForTopic } from '../lib/subtopicClassifier';
import { validateTaskFormulas } from '../lib/mathValidation';
import { saveTasksToCloud } from '../lib/storage';
import TaskCard from './TaskCard';

const GuideModal = lazy(() => import('./GuideModal'));

export type CreatorTab = 'ai' | 'manual' | 'markdown';
type FigureBuilderKind = 'none' | 'graph' | 'triangle' | 'unit-circle';

export interface ParallelLaunchRequest {
  seq: number;
  sourceShortId: string;
  course: CourseName;
}

interface Props {
  activeCourse: CourseName;
  targetCourse: CourseName;
  onTargetCourseChange: (course: CourseName) => void;
  teacherPin: string;
  searchablePool: MathTask[];
  busy: boolean;
  onBusyChange: (busy: boolean) => void;
  onStatusMsg: (msg: string) => void;
  onErrorMsg: (msg: string) => void;
  onTasksUpdated: (tasks: MathTask[]) => void;
  onSendParsedToPreview: (tasks: MathTask[]) => void;
  markdownInput: string;
  onMarkdownInputChange: (val: string) => void;
  importCalculatorMode: 'default' | 'allowed' | 'forbidden';
  onImportCalculatorModeChange: (
    mode: 'default' | 'allowed' | 'forbidden'
  ) => void;
  onPreviewTextImport: () => void;
  onFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  parallelLaunchRequest?: ParallelLaunchRequest | null;
}

class PreviewErrorBoundary extends React.Component<
  { children: React.ReactNode; resetKey: string },
  { errorMessage: string | null }
> {
  constructor(props: { children: React.ReactNode; resetKey: string }) {
    super(props);
    this.state = { errorMessage: null };
  }

  static getDerivedStateFromError(error: unknown) {
    return {
      errorMessage:
        error instanceof Error
          ? error.message
          : 'Kunde inte rendera förhandsgranskningen.',
    };
  }

  componentDidUpdate(prevProps: { resetKey: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.errorMessage) {
      this.setState({ errorMessage: null });
    }
  }

  render() {
    if (this.state.errorMessage) {
      return (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
          Förhandsgranskningsfel: {this.state.errorMessage}
        </div>
      );
    }
    return this.props.children;
  }
}

const CHATGPT_URL = ['https:', '', 'chatgpt.com', ''].join('/');
const GEMINI_URL = ['https:', '', 'gemini.google.com', 'app'].join('/');

const LATEX_SNIPPETS = [
  { label: '$x$', insert: '$x$' },
  { label: 'Bråk', insert: '$\\frac{a}{b}$' },
  { label: 'Rot', insert: '$\\sqrt{x}$' },
  { label: 'Potens', insert: '$x^{2}$' },
  { label: 'Integral', insert: '$\\int_{a}^{b} f(x)\\,dx$' },
  { label: 'Gränsvärde', insert: '$\\lim_{x \\to \\infty}$' },
  { label: 'Block $$', insert: '\n$$\n\n$$\n' },
];

const POINT_PRESETS: Array<{ label: string; e: number; c: number; a: number }> =
  [
    { label: '1 E', e: 1, c: 0, a: 0 },
    { label: '2 E', e: 2, c: 0, a: 0 },
    { label: '1 C', e: 0, c: 1, a: 0 },
    { label: '2 C', e: 0, c: 2, a: 0 },
    { label: '1 E + 1 C', e: 1, c: 1, a: 0 },
    { label: '2 A', e: 0, c: 0, a: 2 },
    { label: '1 E + 1 C + 1 A', e: 1, c: 1, a: 1 },
    { label: '1 C + 2 A', e: 0, c: 1, a: 2 },
  ];

function upgradeLegacyFigureBlocks(markdown: string): string {
  return markdown.replace(
    /```figur(?:e)?[ \t]*\r?\n([\s\S]*?)```/gi,
    (fullMatch, jsonBody: string) => {
      try {
        const parsed = JSON.parse(jsonBody.trim()) as Record<string, unknown>;
        if (!parsed || typeof parsed !== 'object') return fullMatch;

        if (parsed.type === 'unit_circle') {
          const upgraded = {
            type: 'unit-circle',
            angleDeg: Number(parsed.angleDeg) || 135,
            angleLabel:
              typeof parsed.angleLabel === 'string'
                ? parsed.angleLabel
                : typeof parsed.label === 'string'
                  ? parsed.label
                  : 'v',
            pointLabel:
              typeof parsed.pointLabel === 'string' ? parsed.pointLabel : 'P',
          };
          return `\`\`\`figur\n${JSON.stringify(upgraded, null, 2)}\n\`\`\``;
        }

        if (
          parsed.type === 'graph' &&
          !Array.isArray(parsed.functions) &&
          typeof parsed.fn === 'string' &&
          parsed.fn.trim()
        ) {
          const primaryFn = parsed.fn.trim();
          const secondaryFn =
            typeof parsed.fn2 === 'string' ? parsed.fn2.trim() : '';

          const functions: Array<{ fn: string; label?: string }> = [
            {
              fn: primaryFn,
              ...(typeof parsed.label === 'string' && parsed.label.trim()
                ? { label: parsed.label.trim() }
                : {}),
            },
          ];
          if (secondaryFn) {
            functions.push({
              fn: secondaryFn,
              ...(typeof parsed.label2 === 'string' && parsed.label2.trim()
                ? { label: parsed.label2.trim() }
                : {}),
            });
          }

          const upgraded: Record<string, unknown> = {
            type: 'graph',
            xMin: Number(parsed.xMin ?? -5),
            xMax: Number(parsed.xMax ?? 5),
            yMin: Number(parsed.yMin ?? -5),
            yMax: Number(parsed.yMax ?? 5),
            ...(parsed.piTicks ? { piTicks: true } : {}),
            functions,
          };

          if (
            !Array.isArray(parsed.shaded) &&
            parsed.shadeFrom !== undefined &&
            parsed.shadeTo !== undefined &&
            Number.isFinite(Number(parsed.shadeFrom)) &&
            Number.isFinite(Number(parsed.shadeTo))
          ) {
            upgraded.shaded = [
              {
                upper: primaryFn,
                lower: secondaryFn || '0',
                from: Number(parsed.shadeFrom),
                to: Number(parsed.shadeTo),
              },
            ];
          }

          return `\`\`\`figur\n${JSON.stringify(upgraded, null, 2)}\n\`\`\``;
        }

        return fullMatch;
      } catch {
        return fullMatch;
      }
    }
  );
}

async function copyTextSafely(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  }
}

function downloadMarkdownFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function serializeTaskToMarkdown(task: MathTask, index = 1): string {
  const clean = normalizeTask(task);
  const pointParts: string[] = [];
  if (clean.points.e > 0) pointParts.push(`${clean.points.e} E`);
  if (clean.points.c > 0) pointParts.push(`${clean.points.c} C`);
  if (clean.points.a > 0) pointParts.push(`${clean.points.a} A`);
  const pointsLabel =
    pointParts.length > 0 ? pointParts.join(', ') : `1 ${clean.level}`;

  const lines: string[] = [
    `### Uppgift ${index} | ${clean.part} | ${clean.topic} | Nivå ${clean.level} (${pointsLabel})`,
  ];

  if (clean.subtopic) {
    lines.push(`Moment: ${clean.subtopic}`);
  }

  lines.push('', clean.prompt.trim(), '');

  if (clean.shortAnswer) {
    lines.push(`Kortfacit: ${clean.shortAnswer.trim()}`);
  }
  if (clean.hint) {
    lines.push(`Ledtråd: ${clean.hint.trim()}`);
  }
  lines.push(`Lösning: ${clean.solution.trim()}`);
  if (clean.grading) {
    lines.push(`Bedömning: ${clean.grading.trim()}`);
  }

  return lines.join('\n');
}
const COURSES_WITHOUT_GEOGEBRA_PART = [
  'Matematik – nivå 1b',
  'Matematik – nivå 1c',
];

export default function TaskCreatorStudio({
  targetCourse,
  onTargetCourseChange,
  teacherPin,
  searchablePool,
  busy,
  onBusyChange,
  onStatusMsg,
  onErrorMsg,
  onTasksUpdated,
  onSendParsedToPreview,
  markdownInput,
  onMarkdownInputChange,
  importCalculatorMode,
  onImportCalculatorModeChange,
  onPreviewTextImport,
  onFileUpload,
  parallelLaunchRequest,
}: Props) {
  const [activeTab, setActiveTab] = useState<CreatorTab>('ai');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedBuiltPrompt, setCopiedBuiltPrompt] = useState(false);
  const [teacherGuideOpen, setTeacherGuideOpen] = useState(false);

  const targetCourseDef = useMemo(
    () =>
      COURSE_CATALOG.find((c) => c.id === targetCourse) ??
      COURSE_CATALOG[3] ??
      COURSE_CATALOG[0],
    [targetCourse]
  );

  // =========================================================================
  // FLIK 1: AI-PROMPTBYGGARE
  // =========================================================================
  const [aiPart, setAiPart] = useState<ExamPart | 'MIXED'>('Delprov B');
  const [aiTopic, setAiTopic] = useState<string>('MIXED');
  const [aiSubtopic, setAiSubtopic] = useState<string>('ANY');
  const [aiLevel, setAiLevel] = useState<'E' | 'C' | 'A' | 'MIXED'>('MIXED');
  const [aiCountInput, setAiCountInput] = useState<string>('3');
  const [aiFigureType, setAiFigureType] = useState<
    'none' | 'graph' | 'triangle' | 'unit-circle' | 'auto'
  >('none');
  const [aiCustomNotes, setAiCustomNotes] = useState<string>('');
  const [aiPastedResponse, setAiPastedResponse] = useState<string>('');
  const [autoDownloadMdOnPaste, setAutoDownloadMdOnPaste] =
    useState<boolean>(true);
  const [askAiForFile, setAskAiForFile] = useState<boolean>(true);
  const [aiImportAsExamOnly, setAiImportAsExamOnly] = useState<boolean>(false);
  const [activeParallelSourceId, setActiveParallelSourceId] = useState<
    string | null
  >(null);

  useEffect(() => {
    if (!parallelLaunchRequest) return;
    setActiveTab('ai');
    setAiImportAsExamOnly(true);
    setAiPastedResponse('');
    setActiveParallelSourceId(parallelLaunchRequest.sourceShortId);
  }, [parallelLaunchRequest]);

  const aiCount = useMemo(() => {
    const parsed = parseInt(aiCountInput, 10);
    if (!Number.isFinite(parsed)) return 3;
    return Math.max(1, Math.min(15, parsed));
  }, [aiCountInput]);

  const aiAvailableSubtopics = useMemo(() => {
    if (aiTopic === 'MIXED') return [];
    const matching = searchablePool.filter(
      (t) => taskMatchesCourse(t, targetCourse) && t.topic === aiTopic
    );
    return getSubtopicsForTopic(aiTopic, targetCourse, matching);
  }, [aiTopic, searchablePool, targetCourse]);

  useEffect(() => {
    setAiTopic('MIXED');
    setAiSubtopic('ANY');
  }, [targetCourse]);

  const getDefaultMdFilename = (): string => {
    const slug = targetCourseDef.shortTitle.toLowerCase().replace(/\s+/g, '-');
    const datePart = new Date().toISOString().slice(0, 10);
    return `np-uppgifter-${slug}-${datePart}.md`;
  };

  const buildComposedAiPrompt = (): string => {
    const targetCount = aiCount;
    const rawBaseTemplate = buildAiPromptTemplate(targetCourseDef.id);
    const baseTemplate = rawBaseTemplate
      .replace(/\b(Skapa|Generera|Skriv)\s+\d+\b/gi, `$1 ${targetCount}`)
      .replace(
        /\b\d+(\s+(?:st\.?|NP-liknande|nya|fullständiga|varierade|olika))*\s+(uppgifter|matematikuppgifter|NP-uppgifter)\b/gi,
        (match) => match.replace(/\b\d+\b/, String(targetCount))
      );

    const topicInstruction =
      aiTopic === 'MIXED'
        ? `Blanda lämpliga ämnesområden från ${targetCourseDef.id}.`
        : `Ämnesområde: ${getTopicDisplayLabel(targetCourse, aiTopic)}${
            aiSubtopic !== 'ANY' ? ` (specifikt moment: ${aiSubtopic})` : ''
          }.`;

          const isWithoutGeoGebra =
          COURSES_WITHOUT_GEOGEBRA_PART.includes(targetCourse);
    
        const partInstruction =
          aiPart === 'MIXED'
            ? isWithoutGeoGebra
              ? 'Variera mellan Delprov A (utan digitala verktyg) och Delprov B (med digitala verktyg).'
              : 'Variera mellan Delprov A (utan digitala verktyg), Delprov B (GeoGebra) och Delprov C (enkel miniräknare).'
            : aiPart === 'Delprov A'
              ? 'Delprov A (UTAN miniräknare/digitala verktyg – välj siffror så att alla beräkningar, rötter, logaritmer och integraler går att lösa exakt för hand).'
              : aiPart === 'Delprov C'
                ? 'Delprov C (MED enkel miniräknare – får innehålla realistiska decimaltal och numeriska beräkningar, men inga uppgifter som kräver grafritning eller GeoGebra).'
                : isWithoutGeoGebra
                  ? 'Delprov B (MED miniräknare/digitala verktyg – får innehålla realistiska decimaltal, modellering och numerisk lösning).'
                  : 'Delprov B (MED GeoGebra/digitala verktyg – får innehålla grafisk lösning, regression, modellering och numeriska metoder).';

    const levelInstruction =
      aiLevel === 'MIXED'
        ? 'Blanda svårighetsgrader med tydlig progression (E-, C- och A-nivå).'
        : `Samtliga uppgifter ska ligga på betygsnivå ${aiLevel}.`;

    const figureInstructionMap: Record<typeof aiFigureType, string> = {
      none: 'Skapa rena text-/formeluppgifter utan ```figur-block.',
      graph:
        'Inkludera en ```figur-kodruta av typen `"graph"` i VARJE uppgift. Följ exakt JSON-strukturen i mallen ovan med `"functions": [{ "fn": "...", "label": "..." }]` och vid skuggad area `"shaded": [{ "upper": "...", "lower": "0", "from": ..., "to": ... }]`. Lägg ALDRIG `"fn"` på rotnivå! Anpassa `xMin`, `xMax`, `yMin`, `yMax` så att nollställen, extrempunkter och skuggade områden syns tydligt.',
      triangle:
        'Inkludera en ```figur-kodruta av typen `"triangle"` i VARJE uppgift enligt exakt JSON-strukturen i mallen ovan (`"sas"`, `"sideLabels"`, `"angles"`).',
      'unit-circle':
        'Inkludera en ```figur-kodruta av typen `"unit-circle"` (med bindestreck) i VARJE uppgift enligt exakt JSON-strukturen i mallen ovan (`"angleDeg"`, `"angleLabel"`, `"pointLabel"`).',
      auto: 'Lägg till en ```figur-kodruta endast när en graf, triangel eller enhetscirkel genuint behövs för att lösa uppgiften, och följ exakt JSON-strukturen i mallen ovan (`"functions"`, `"shaded"`, `"triangle"` eller `"unit-circle"`).',
    };

    const outputFormatRule = askAiForFile
      ? `VIKTIGT OM FIL & FORMAT: Skapa och bifoga en nedladdningsbar Markdown-fil med filnamnet \`np-uppgifter.md\` som innehåller samtliga ${targetCount} uppgifter (börja med \`### Uppgift 1\` och avsluta med \`### Uppgift ${targetCount}\`). Skriv DESSUTOM ut hela Markdown-koden direkt i chatten i ett rått kodblock (\`\`\`markdown ... \`\`\`) så att den enkelt kan kopieras.`
      : `VIKTIGT: Svara ENDAST med samtliga ${targetCount} färdiga uppgifter i ren Markdown (börja direkt med \`### Uppgift 1\` och avsluta med \`### Uppgift ${targetCount}\`). Skriv ingen inledande hälsning och ingen avslutande kommentar.`;

    return [
      `UPPDRAG: Skapa EXAKT ${targetCount} st fullständiga NP-uppgifter (numrerade från \`### Uppgift 1\` hela vägen till \`### Uppgift ${targetCount}\`) för kursen ${targetCourseDef.id}. Avbryt inte efter 5 uppgifter – leverera samtliga ${targetCount} st i ett och samma svar.`,
      '',
      baseTemplate,
      '',
      '---',
      '### KVALITETSKRAV (SVENSKT NATIONELLT PROV-SNITT)',
      '- **Matematisk precision:** Kontrollräkna varje uppgift i två steg innan du skriver ut facit så att svar och lösningsgång stämmer 100 %.',
      '- **Tydlig NP-struktur:** Använd realistisk svensk kontext vid tillämpade uppgifter. Undvik krystade tal.',
      '- **Fullständiga fält i varje uppgift:** Varje uppgift MÅSTE innehålla:',
      '  - Rubrik: `### Uppgift X | Delprov A/B/C | Ämnesområde | Nivå E/C/A (t.ex. 1 E, 1 C)`',
      '  - `Moment: <specifikt centralt innehåll>`',
      '  - Själva uppgiftstexten (med eventuell ```figur-kodruta i exakt samma JSON-format som i mallen ovan)',
      '  - `Kortfacit: <kort, entydigt svar för självrättning>`',
      '  - `Ledtråd: <en kort puff i rätt riktning utan att avslöja svaret>`',
      '  - `Lösning: <tydlig steg-för-steg-lösning med KaTeX>`',
      '  - `Bedömning: <poängfördelning enligt Skolverket, t.ex. +1 E för..., +1 C för...>`',
      '- **KaTeX-hygien:** Använd `$ ... $` för inline-matematik och `$$ ... $$` för fristående ekvationer. Blanda aldrig svenska ord inuti `$ ... $` utan `\\text{...}`.',
      '',
      '---',
      '### BESTÄLLNING FRÅN LÄRAREN',
      `- **Kurs:** ${targetCourseDef.id}`,
      `- **Antal uppgifter:** EXAKT ${targetCount} st (Uppgift 1 t.o.m. Uppgift ${targetCount})`,
      `- **Delprov:** ${partInstruction}`,
      `- **Innehåll:** ${topicInstruction}`,
      `- **Nivå:** ${levelInstruction}`,
      `- **Figur:** ${figureInstructionMap[aiFigureType]}`,
      aiCustomNotes.trim()
        ? `- **Särskilda önskemål:** ${aiCustomNotes.trim()}`
        : '',
      '',
      outputFormatRule,
    ]
      .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
      .join('\n');
  };

  const handleCopyComposedPrompt = async () => {
    setAiCountInput(String(aiCount));
    const promptText = buildComposedAiPrompt();
    const ok = await copyTextSafely(promptText);
    if (!ok) {
      onErrorMsg(
        'Kunde inte kopiera automatiskt i den här webbläsarramen. Öppna appen i en egen flik eller använd Markdown-fliken.'
      );
      return;
    }
    setCopiedBuiltPrompt(true);
    onErrorMsg('');
    onStatusMsg(
      `AI-prompt för ${aiCount} uppgifter kopierad! Klistra in den i ChatGPT eller Gemini, kopiera svaret och klicka på "Klistra in från urklipp & förhandsgranska".`
    );
    setTimeout(() => setCopiedBuiltPrompt(false), 3000);
  };

  const handlePreparePromptForExternalAi = async (label: string) => {
    setAiCountInput(String(aiCount));
    const ok = await copyTextSafely(buildComposedAiPrompt());
    onErrorMsg('');
    if (ok) {
      setCopiedBuiltPrompt(true);
      onStatusMsg(
        `Prompten för ${aiCount} uppgifter är kopierad! Klistra in den i ${label} (Ctrl+V / Cmd+V).`
      );
      setTimeout(() => setCopiedBuiltPrompt(false), 3000);
    }
  };

  const handleDownloadCurrentAiMarkdown = () => {
    const content = upgradeLegacyFigureBlocks(
      (aiPastedResponse.trim() || markdownInput.trim()).trim()
    );
    if (!content) {
      onErrorMsg('Ingen AI-text att ladda ner ännu.');
      return;
    }
    const filename = getDefaultMdFilename();
    downloadMarkdownFile(filename, content);
    onStatusMsg(`Laddade ner ${filename} till din dator.`);
  };

  const processPastedAiMarkdown = (rawText: string) => {
    if (!teacherPin.trim()) {
      onErrorMsg('Lås upp lärarläget med din lärarkod först.');
      return;
    }
    const withoutOuterFence = rawText
      .trim()
      .replace(/^(`{3,4})(?:markdown|md)?[ \t]*\r?\n([\s\S]*?)\r?\n\1$/i, '$2');
    const cleaned = upgradeLegacyFigureBlocks(withoutOuterFence.trim());
    if (!cleaned) {
      onErrorMsg('Klistra in svaret från AI:n först.');
      return;
    }

    onErrorMsg('');
    onStatusMsg('');
    onMarkdownInputChange(cleaned);

    let downloadedName = '';
    if (autoDownloadMdOnPaste) {
      downloadedName = getDefaultMdFilename();
      downloadMarkdownFile(downloadedName, cleaned);
    }

    const parsed = parseMarkdownTasks(cleaned, targetCourse).map((task) => ({
      ...task,
      isExamOnly: aiImportAsExamOnly,
    }));
    if (parsed.length === 0) {
      setActiveTab('markdown');
      onErrorMsg(
        'Texten kunde inte tolkas automatiskt som uppgifter. Den har lagts i Markdown-fliken så att du kan kontrollera ###-rubrikerna.'
      );
      return;
    }

    onSendParsedToPreview(parsed);
    onStatusMsg(
      downloadedName
        ? `Tolkade ${parsed.length} uppgift(er) och sparade ${downloadedName}! Granska dem nedan innan du sparar i Supabase.`
        : `Tolkade ${parsed.length} uppgift(er)! Granska dem nedan innan du sparar i Supabase.`
    );
  };

  const handlePasteFromClipboardAndPreview = async () => {
    try {
      const clipText = await navigator.clipboard.readText();
      if (!clipText.trim()) {
        onErrorMsg(
          'Urklippet är tomt. Kopiera svaret från ChatGPT eller Gemini först.'
        );
        return;
      }
      const upgraded = upgradeLegacyFigureBlocks(clipText);
      setAiPastedResponse(upgraded);
      processPastedAiMarkdown(upgraded);
    } catch {
      onErrorMsg(
        'Webbläsaren blockerade automatisk läsning av urklipp – klistra in svaret i textrutan nedan (Ctrl+V / Cmd+V) och klicka på Förhandsgranska.'
      );
    }
  };

  // =========================================================================
  // FLIK 2: VISUELL UPPGIFTS- & FIGURBYGGARE
  // =========================================================================
  const [manualPart, setManualPart] = useState<ExamPart>('Delprov B');
  const [manualCalcOverride, setManualCalcOverride] = useState<
    'default' | 'allowed' | 'forbidden'
  >('default');
  const [manualTopic, setManualTopic] = useState<string>(
    () => targetCourseDef.topics[0]?.title ?? ''
  );
  const [manualSubtopic, setManualSubtopic] = useState<string>('');
  const [manualCustomSubtopic, setManualCustomSubtopic] = useState<string>('');
  const [manualLevel, setManualLevel] = useState<'E' | 'C' | 'A'>('E');
  const [manualPointsE, setManualPointsE] = useState<number>(1);
  const [manualPointsC, setManualPointsC] = useState<number>(0);
  const [manualPointsA, setManualPointsA] = useState<number>(0);
  const [manualPrompt, setManualPrompt] = useState<string>(
    "Bestäm derivatan $f'(x)$ då $f(x) = 3x^2 - 4x + 5$."
  );
  const [manualShortAnswer, setManualShortAnswer] = useState<string>(
    "$f'(x) = 6x - 4$"
  );
  const [manualHint, setManualHint] = useState<string>(
    'Derivera term för term med deriveringsregeln för potensfunktioner.'
  );
  const [manualSolution, setManualSolution] = useState<string>(
    "Vi deriverar varje term var för sig:\n$$f'(x) = 3 \\cdot 2x - 4 = 6x - 4$$"
  );
  const [manualGrading, setManualGrading] = useState<string>(
    '+1 E för korrekt derivering av samtliga termer.'
  );
  const [manualExamOnly, setManualExamOnly] = useState<boolean>(false);
  const [manualExtraCourses, setManualExtraCourses] = useState<CourseName[]>(
    []
  );
  const [manualSaving, setManualSaving] = useState<boolean>(false);

  // Visuell figurbyggare
  const [figureKind, setFigureKind] = useState<FigureBuilderKind>('none');
  const [graphFn, setGraphFn] = useState<string>('x^2 - 2*x');
  const [graphFnLabel, setGraphFnLabel] = useState<string>('f(x)');
  const [graphFn2, setGraphFn2] = useState<string>('');
  const [graphFn2Label, setGraphFn2Label] = useState<string>('g(x)');
  const [graphXMin, setGraphXMin] = useState<number>(-2);
  const [graphXMax, setGraphXMax] = useState<number>(4);
  const [graphYMin, setGraphYMin] = useState<number>(-2);
  const [graphYMax, setGraphYMax] = useState<number>(6);
  const [graphShadeFrom, setGraphShadeFrom] = useState<string>('0');
  const [graphShadeTo, setGraphShadeTo] = useState<string>('2');
  const [graphPiTicks, setGraphPiTicks] = useState<boolean>(false);

  const [triGeomB, setTriGeomB] = useState<number>(7);
  const [triGeomC, setTriGeomC] = useState<number>(9);
  const [triGeomAngleA, setTriGeomAngleA] = useState<number>(50);
  const [triSideA, setTriSideA] = useState<string>('x');
  const [triSideB, setTriSideB] = useState<string>('7,0 cm');
  const [triSideC, setTriSideC] = useState<string>('9,0 cm');
  const [triAngleALabel, setTriAngleALabel] = useState<string>('50°');
  const [triRightAngle, setTriRightAngle] = useState<boolean>(false);

  const [unitAngleDeg, setUnitAngleDeg] = useState<number>(135);
  const [unitAngleLabel, setUnitAngleLabel] = useState<string>('v');
  const [unitPointLabel, setUnitPointLabel] = useState<string>('P');

  const [customFigureJson, setCustomFigureJson] = useState<string>('');
  const [figureJsonEditedManually, setFigureJsonEditedManually] =
    useState<boolean>(false);

  const promptTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const firstTopic = targetCourseDef.topics[0]?.title ?? '';
    setManualTopic(firstTopic);
    setManualSubtopic('');
    setManualCustomSubtopic('');
    setManualExtraCourses((prev) =>
      prev.filter((c) => c !== targetCourseDef.id)
    );
  }, [targetCourseDef]);

  const manualAvailableSubtopics = useMemo(() => {
    if (!manualTopic) return [];
    const matching = searchablePool.filter(
      (t) => taskMatchesCourse(t, targetCourse) && t.topic === manualTopic
    );
    return getSubtopicsForTopic(manualTopic, targetCourse, matching);
  }, [manualTopic, searchablePool, targetCourse]);

  const generatedFigureJson = useMemo(() => {
    if (figureKind === 'none') return '';

    if (figureKind === 'graph') {
      const primaryFn = graphFn.trim() || 'x^2';
      const secondaryFn = graphFn2.trim();
      const functions: Array<{ fn: string; label?: string }> = [
        {
          fn: primaryFn,
          ...(graphFnLabel.trim() ? { label: graphFnLabel.trim() } : {}),
        },
      ];
      if (secondaryFn) {
        functions.push({
          fn: secondaryFn,
          ...(graphFn2Label.trim() ? { label: graphFn2Label.trim() } : {}),
        });
      }

      const payload: Record<string, unknown> = {
        type: 'graph',
        xMin: Number(graphXMin) || -5,
        xMax: Number(graphXMax) || 5,
        yMin: Number(graphYMin) || -5,
        yMax: Number(graphYMax) || 5,
        ...(graphPiTicks ? { piTicks: true } : {}),
        functions,
      };

      const fromNum = Number(graphShadeFrom);
      const toNum = Number(graphShadeTo);
      if (
        graphShadeFrom.trim() !== '' &&
        graphShadeTo.trim() !== '' &&
        Number.isFinite(fromNum) &&
        Number.isFinite(toNum)
      ) {
        payload.shaded = [
          {
            upper: primaryFn,
            lower: secondaryFn || '0',
            from: fromNum,
            to: toNum,
          },
        ];
      }

      return JSON.stringify(payload, null, 2);
    }

    if (figureKind === 'triangle') {
      const payload: Record<string, unknown> = {
        type: 'triangle',
        sas: {
          b: Number(triGeomB) || 7,
          c: Number(triGeomC) || 9,
          angleA: triRightAngle ? 90 : Number(triGeomAngleA) || 50,
        },
        sideLabels: {
          a: triSideA.trim(),
          b: triSideB.trim(),
          c: triSideC.trim(),
        },
        angles: triAngleALabel.trim()
          ? [{ vertex: 'A', label: triAngleALabel.trim() }]
          : [],
        ...(triRightAngle ? { right: true } : {}),
      };
      return JSON.stringify(payload, null, 2);
    }

    return JSON.stringify(
      {
        type: 'unit-circle',
        angleDeg: Number(unitAngleDeg) || 135,
        angleLabel: unitAngleLabel.trim() || 'v',
        pointLabel: unitPointLabel.trim() || 'P',
      },
      null,
      2
    );
  }, [
    figureKind,
    graphFn,
    graphFnLabel,
    graphFn2,
    graphFn2Label,
    graphXMin,
    graphXMax,
    graphYMin,
    graphYMax,
    graphShadeFrom,
    graphShadeTo,
    graphPiTicks,
    triGeomB,
    triGeomC,
    triGeomAngleA,
    triSideA,
    triSideB,
    triSideC,
    triAngleALabel,
    triRightAngle,
    unitAngleDeg,
    unitAngleLabel,
    unitPointLabel,
  ]);

  useEffect(() => {
    if (!figureJsonEditedManually) {
      setCustomFigureJson(generatedFigureJson);
    }
  }, [generatedFigureJson, figureJsonEditedManually]);

  const liveManualTask = useMemo(() => {
    const activeFigureBlock =
      figureKind !== 'none' && customFigureJson.trim()
        ? `\n\n\`\`\`figur\n${customFigureJson.trim()}\n\`\`\``
        : '';

    const resolvedSubtopic =
      manualSubtopic === '__CUSTOM__'
        ? manualCustomSubtopic.trim()
        : manualSubtopic.trim();

    const resolvedCalc =
      manualCalcOverride === 'allowed'
        ? true
        : manualCalcOverride === 'forbidden'
          ? false
          : manualPart === 'Delprov B' || manualPart === 'Delprov C';

          const raw: MathTask = {
            id: `manual_${Date.now().toString(36)}`,
            course: targetCourse,
            extraCourses: manualExtraCourses.filter((c) => c !== targetCourse),
            part: manualPart,
      topic: manualTopic || targetCourseDef.topics[0]?.title || 'Algebra',
      ...(resolvedSubtopic ? { subtopic: resolvedSubtopic } : {}),
      level: manualLevel,
      points: {
        e: Math.max(0, Number(manualPointsE) || 0),
        c: Math.max(0, Number(manualPointsC) || 0),
        a: Math.max(0, Number(manualPointsA) || 0),
      },
      prompt: `${manualPrompt.trim()}${activeFigureBlock}`,
      ...(manualShortAnswer.trim()
        ? { shortAnswer: manualShortAnswer.trim() }
        : {}),
      solution:
        manualSolution.trim() || manualShortAnswer.trim() || 'Se facit.',
        ...(manualHint.trim() ? { hint: manualHint.trim() } : {}),
        ...(manualGrading.trim() ? { grading: manualGrading.trim() } : {}),
        calculatorAllowed: resolvedCalc,
        isExamOnly: manualExamOnly,
        source: 'supabase',
      };
  
      return normalizeTask(raw);
    }, [
      figureKind,
      customFigureJson,
      manualSubtopic,
      manualCustomSubtopic,
      manualCalcOverride,
      manualPart,
      targetCourse,
      manualTopic,
      targetCourseDef,
      manualLevel,
      manualPointsE,
      manualPointsC,
      manualPointsA,
      manualPrompt,
      manualShortAnswer,
      manualSolution,
      manualHint,
      manualGrading,
      manualExamOnly,
    ]);

  const liveFormulaIssues = useMemo(
    () => validateTaskFormulas(liveManualTask),
    [liveManualTask]
  );

  const handleInsertLatexSnippet = (snippet: string) => {
    const el = promptTextareaRef.current;
    if (!el) {
      setManualPrompt((prev) => `${prev} ${snippet}`);
      return;
    }
    const start = el.selectionStart ?? manualPrompt.length;
    const end = el.selectionEnd ?? manualPrompt.length;
    const next =
      manualPrompt.slice(0, start) + snippet + manualPrompt.slice(end);
    setManualPrompt(next);
    setTimeout(() => {
      el.focus();
      const cursor = start + snippet.length;
      el.setSelectionRange(cursor, cursor);
    }, 10);
  };

  const handleResetManualForm = () => {
    setManualPrompt('');
    setManualShortAnswer('');
    setManualHint('');
    setManualSolution('');
    setManualGrading('');
    setFigureKind('none');
    setFigureJsonEditedManually(false);
  };

  const handleSaveManualDirectly = async () => {
    if (!teacherPin.trim()) {
      onErrorMsg('Lås upp lärarläget med din lärarkod först.');
      return;
    }
    if (!manualPrompt.trim()) {
      onErrorMsg('Skriv in en uppgiftstext först.');
      return;
    }
    if (liveFormulaIssues.length > 0) {
      const first = liveFormulaIssues[0];
      onErrorMsg(
        `Åtgärda KaTeX-felet i ${first.field} innan du sparar: "${first.formula}" (${first.error})`
      );
      return;
    }

    setManualSaving(true);
    onBusyChange(true);
    onErrorMsg('');
    onStatusMsg('');

    try {
      const toSave: MathTask = {
        ...liveManualTask,
        id: `task_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      };
      const updated = await saveTasksToCloud([toSave], teacherPin);
      onTasksUpdated(updated);
      onStatusMsg(
        `Uppgiften sparades direkt i Supabase under ${targetCourseDef.shortTitle}!`
      );
      handleResetManualForm();
    } catch (err) {
      onErrorMsg(
        err instanceof Error ? err.message : 'Kunde inte spara uppgiften.'
      );
    } finally {
      setManualSaving(false);
      onBusyChange(false);
    }
  };

  const handleSendManualToPreview = () => {
    if (!manualPrompt.trim()) {
      onErrorMsg('Skriv in en uppgiftstext först.');
      return;
    }
    const toQueue: MathTask = {
      ...liveManualTask,
      id: `task_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    };
    onSendParsedToPreview([toQueue]);
    handleResetManualForm();
  };

  const handleDownloadManualMarkdown = () => {
    if (!manualPrompt.trim()) {
      onErrorMsg('Skriv in en uppgiftstext först.');
      return;
    }
    const md = serializeTaskToMarkdown(liveManualTask, 1);
    const slug = targetCourseDef.shortTitle.toLowerCase().replace(/\s+/g, '-');
    downloadMarkdownFile(`np-uppgift-${slug}.md`, md);
    onStatusMsg('Uppgiften exporterades som .md-fil.');
  };

  const handleCopyPromptTemplate = async () => {
    const ok = await copyTextSafely(buildAiPromptTemplate(targetCourseDef.id));
    if (ok) {
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
    }
  };

  const hasDownloadableAiText = Boolean(
    aiPastedResponse.trim() || markdownInput.trim()
  );

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      {/* Fliknavigering + lärarlathund + gemensam målkurs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('ai')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              activeTab === 'ai'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>AI-promptbyggare</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('manual')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              activeTab === 'manual'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <PenTool className="h-3.5 w-3.5" />
            <span>Skapa manuellt & figurbyggare</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('markdown')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              activeTab === 'markdown'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Klistra in / exportera Markdown</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTeacherGuideOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            title="Snabbguide för lärare"
          >
            <HelpCircle className="h-3.5 w-3.5 text-indigo-600" />
            <span>Lärarlathund</span>
          </button>

          <label
            htmlFor="studio-target-course"
            className="text-xs font-semibold text-slate-600"
          >
            Målkurs:
          </label>
          <select
            id="studio-target-course"
            value={targetCourse}
            onChange={(e) => onTargetCourseChange(e.target.value as CourseName)}
            disabled={busy || manualSaving}
            className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-bold text-indigo-950 focus:border-indigo-500 focus:bg-white focus:outline-none"
          >
            {COURSE_CATALOG.map((c) => (
              <option key={c.id} value={c.id}>
                {c.id}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* =================================================================== */}
      {/* FLIK 1: AI-PROMPTBYGGARE                                            */}
      {/* =================================================================== */}
      {activeTab === 'ai' && (
        <div className="mt-4 space-y-4">
          {activeParallelSourceId && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-purple-300 bg-purple-50/90 p-3.5 text-xs text-purple-950">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 font-bold">
                  <Sparkles className="h-4 w-4 text-purple-600" />
                  <span>
                    Parallellprompt för {activeParallelSourceId} ligger klar i
                    urklipp!
                  </span>
                </div>
                <p className="text-purple-900/85">
                  1. Klistra in (Ctrl+V / Cmd+V) i ChatGPT eller Gemini. 2.
                  Kopiera svaret och klicka på{' '}
                  <strong>Klistra in från urklipp & förhandsgranska</strong>{' '}
                  nedan – uppgiften är redan förinställd på att sparas i{' '}
                  <strong>provbanken</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveParallelSourceId(null)}
                className="rounded-lg border border-purple-200 bg-white px-2.5 py-1 font-semibold text-purple-800 hover:bg-purple-100"
              >
                Stäng notis
              </button>
            </div>
          )}

          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Skapa NP-uppgifter med din vanliga AI
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Välj kursinnehåll nedan, kopiera den skräddarsydda NP-prompten
              till ChatGPT eller Gemini, och klistra sedan in svaret här för
              automatisk KaTeX-kontroll, .md-fil och import.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Delprov & hjälpmedel
              </label>
              <select
                value={aiPart}
                onChange={(e) =>
                  setAiPart(e.target.value as ExamPart | 'MIXED')
                }
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
              >
                {COURSES_WITHOUT_GEOGEBRA_PART.includes(targetCourse) ? (
                  <>
                    <option value="Delprov A">Delprov A (utan räknare)</option>
                    <option value="Delprov B">Delprov B (med räknare)</option>
                    <option value="MIXED">Blandat (Delprov A & B)</option>
                  </>
                ) : (
                  <>
                    <option value="Delprov A">
                      Delprov A (Utan digitala verktyg)
                    </option>
                    <option value="Delprov B">Delprov B (GeoGebra)</option>
                    <option value="Delprov C">
                      Delprov C (Enkel miniräknare)
                    </option>
                    <option value="MIXED">Blandat (Delprov A, B & C)</option>
                  </>
                )}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Ämnesområde
              </label>
              <select
                value={aiTopic}
                onChange={(e) => {
                  setAiTopic(e.target.value);
                  setAiSubtopic('ANY');
                }}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
              >
                <option value="MIXED">Blandade områden i kursen</option>
                {targetCourseDef.topics.map((t) => (
                  <option key={t.title} value={t.title}>
                    {getTopicDisplayLabel(targetCourse, t.title)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Specifikt moment
              </label>
              <select
                value={aiSubtopic}
                onChange={(e) => setAiSubtopic(e.target.value)}
                disabled={aiTopic === 'MIXED'}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none disabled:opacity-50"
              >
                <option value="ANY">
                  {aiTopic === 'MIXED'
                    ? 'Välj område först...'
                    : 'Alla moment i området'}
                </option>
                {aiAvailableSubtopics.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Betygsnivå
              </label>
              <select
                value={aiLevel}
                onChange={(e) =>
                  setAiLevel(e.target.value as 'E' | 'C' | 'A' | 'MIXED')
                }
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
              >
                <option value="MIXED">Blandat (E, C och A)</option>
                <option value="E">Endast nivå E</option>
                <option value="C">Endast nivå C</option>
                <option value="A">Endast nivå A</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Antal uppgifter (1–15)
              </label>
              <input
                type="number"
                min={1}
                max={15}
                value={aiCountInput}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setAiCountInput(e.target.value)}
                onBlur={() => setAiCountInput(String(aiCount))}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Figur / graf
              </label>
              <select
                value={aiFigureType}
                onChange={(e) =>
                  setAiFigureType(
                    e.target.value as
                      | 'none'
                      | 'graph'
                      | 'triangle'
                      | 'unit-circle'
                      | 'auto'
                  )
                }
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
              >
                <option value="none">Ingen figur</option>
                <option value="auto">AI väljer vid behov</option>
                <option value="graph">Funktionsgraf / integral</option>
                <option value="triangle">Geometrisk figur / triangel</option>
                <option value="unit-circle">Enhetscirkel</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Egna önskemål eller kontext (valfritt)
            </label>
            <input
              type="text"
              value={aiCustomNotes}
              onChange={(e) => setAiCustomNotes(e.target.value)}
              placeholder="t.ex. Tillämpat problem med bakterietillväxt, eller rotationsvolym kring x-axeln..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Steg 1: Kopiera färdig prompt & öppna AI */}
          <div className="space-y-2.5 rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyComposedPrompt}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-700"
              >
                {copiedBuiltPrompt ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                <span>
                  {copiedBuiltPrompt
                    ? 'Prompt kopierad! Klistra in i AI:n'
                    : `1. Kopiera färdig AI-prompt (${aiCount} uppg.)`}
                </span>
              </button>

              <a
                href={CHATGPT_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => handlePreparePromptForExternalAi('ChatGPT')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <span>Öppna ChatGPT</span>
                <ExternalLink className="h-3.5 w-3.5 text-slate-500" />
              </a>

              <a
                href={GEMINI_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => handlePreparePromptForExternalAi('Gemini')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold text-indigo-900 hover:bg-indigo-50"
              >
                <span>Öppna Gemini</span>
                <ExternalLink className="h-3.5 w-3.5 text-indigo-600" />
              </a>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-indigo-950">
              <input
                type="checkbox"
                checked={askAiForFile}
                onChange={(e) => setAskAiForFile(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-indigo-300 text-indigo-600"
              />
              <span>
                Be AI:n (Gemini / ChatGPT) skapa och bifoga en nedladdningsbar{' '}
                <code>np-uppgifter.md</code>-fil direkt i chatten
              </span>
            </label>
          </div>

          {/* Steg 2: Klistra in svaret från AI:n */}
          <div className="space-y-2.5 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-emerald-950">
                2. När AI:n har svarat – kopiera svaret och hämta in det hit:
              </span>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handlePasteFromClipboardAndPreview}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  <ClipboardPaste className="h-4 w-4" />
                  <span>Klistra in från urklipp & förhandsgranska</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadCurrentAiMarkdown}
                  disabled={!hasDownloadableAiText}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-50 disabled:opacity-45"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Ladda ner .md</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-emerald-950">
                <input
                  type="checkbox"
                  checked={autoDownloadMdOnPaste}
                  onChange={(e) => setAutoDownloadMdOnPaste(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-emerald-300 text-emerald-600"
                />
                <span>
                  Spara automatiskt en <code>.md</code>-fil till datorn vid
                  inklistring
                </span>
              </label>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-950">
                <input
                  type="checkbox"
                  checked={aiImportAsExamOnly}
                  onChange={(e) => setAiImportAsExamOnly(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-purple-300 text-purple-600"
                />
                <EyeOff className="h-3.5 w-3.5 text-purple-600" />
                <span>Lägg i provbanken (dold för elever)</span>
              </label>
            </div>

            <textarea
              rows={3}
              value={aiPastedResponse}
              onChange={(e) => setAiPastedResponse(e.target.value)}
              placeholder="...eller klistra in AI-svaret manuellt här (Ctrl+V / Cmd+V) och klicka på knapparna nedan..."
              className="w-full rounded-xl border border-emerald-200 bg-white p-2.5 font-mono text-xs text-slate-800 focus:border-emerald-500 focus:outline-none"
            />

            {aiPastedResponse.trim() && (
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleDownloadCurrentAiMarkdown}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Ladda ner .md</span>
                </button>

                <button
                  type="button"
                  onClick={() => processPastedAiMarkdown(aiPastedResponse)}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Tolka & förhandsgranska inklistrad text</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* FLIK 2: SKAPA MANUELLT & VISUELL FIGURBYGGARE                       */}
      {/* =================================================================== */}
      {activeTab === 'manual' && (
        <div className="mt-4 grid gap-6 xl:grid-cols-2">
          {/* Vänster: Formulär */}
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Delprov
                </label>
                <select
                  value={manualPart}
                  onChange={(e) => setManualPart(e.target.value as ExamPart)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                >
                  {COURSES_WITHOUT_GEOGEBRA_PART.includes(targetCourse) ? (
                    <>
                      <option value="Delprov A">Delprov A (ej räknare)</option>
                      <option value="Delprov B">Delprov B (med räknare)</option>
                    </>
                  ) : (
                    <>
                      <option value="Delprov A">
                        Delprov A (Utan digitala verktyg)
                      </option>
                      <option value="Delprov B">Delprov B (GeoGebra)</option>
                      <option value="Delprov C">
                        Delprov C (Enkel miniräknare)
                      </option>
                    </>
                  )}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Hjälpmedel
                </label>
                <select
                  value={manualCalcOverride}
                  onChange={(e) =>
                    setManualCalcOverride(
                      e.target.value as 'default' | 'allowed' | 'forbidden'
                    )
                  }
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                >
                  <option value="default">Enligt delprov</option>
                  <option value="allowed">Miniräknare tillåten</option>
                  <option value="forbidden">Ej miniräknare</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Ämnesområde
                </label>
                <select
                  value={manualTopic}
                  onChange={(e) => {
                    setManualTopic(e.target.value);
                    setManualSubtopic('');
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                >
                  {targetCourseDef.topics.map((t) => (
                    <option key={t.title} value={t.title}>
                      {getTopicDisplayLabel(targetCourse, t.title)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Moment
                </label>
                <select
                  value={manualSubtopic}
                  onChange={(e) => setManualSubtopic(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                >
                  <option value="">Auto-klassificera från text</option>
                  {manualAvailableSubtopics.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                  <option value="__CUSTOM__">+ Skriv eget moment...</option>
                </select>
              </div>
            </div>

            {manualSubtopic === '__CUSTOM__' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Eget momentnamn
                </label>
                <input
                  type="text"
                  value={manualCustomSubtopic}
                  onChange={(e) => setManualCustomSubtopic(e.target.value)}
                  placeholder="t.ex. Deriveringsregler"
                  className="w-full rounded-xl border border-indigo-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            )}

            {/* Nivå & poäng */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-700">
                    Nivå:
                  </span>
                  {(['E', 'C', 'A'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setManualLevel(lvl)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                        manualLevel === lvl
                          ? 'bg-indigo-600 text-white'
                          : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <label className="flex items-center gap-1 font-bold text-emerald-800">
                    <span>E:</span>
                    <input
                      type="number"
                      min={0}
                      max={10}
                      value={manualPointsE}
                      onChange={(e) => setManualPointsE(Number(e.target.value))}
                      className="w-12 rounded-lg border border-slate-300 bg-white px-1.5 py-1 text-center font-mono text-slate-900"
                    />
                  </label>
                  <label className="flex items-center gap-1 font-bold text-amber-800">
                    <span>C:</span>
                    <input
                      type="number"
                      min={0}
                      max={10}
                      value={manualPointsC}
                      onChange={(e) => setManualPointsC(Number(e.target.value))}
                      className="w-12 rounded-lg border border-slate-300 bg-white px-1.5 py-1 text-center font-mono text-slate-900"
                    />
                  </label>
                  <label className="flex items-center gap-1 font-bold text-rose-800">
                    <span>A:</span>
                    <input
                      type="number"
                      min={0}
                      max={10}
                      value={manualPointsA}
                      onChange={(e) => setManualPointsA(Number(e.target.value))}
                      className="w-12 rounded-lg border border-slate-300 bg-white px-1.5 py-1 text-center font-mono text-slate-900"
                    />
                  </label>
                </div>
              </div>

              <div className="mt-2 flex flex-wrap gap-1">
                {POINT_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setManualPointsE(p.e);
                      setManualPointsC(p.c);
                      setManualPointsA(p.a);
                      setManualLevel(p.a > 0 ? 'A' : p.c > 0 ? 'C' : 'E');
                    }}
                    className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:border-indigo-300 hover:text-indigo-700"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Uppgiftstext + KaTeX-knappar */}
            <div>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1">
                <label className="text-xs font-semibold text-slate-700">
                  Uppgiftstext (stöder LaTeX med <code>$...$</code> och{' '}
                  <code>$$...$$</code>)
                </label>
                <div className="flex flex-wrap gap-1">
                  {LATEX_SNIPPETS.map((snip) => (
                    <button
                      key={snip.label}
                      type="button"
                      onClick={() => handleInsertLatexSnippet(snip.insert)}
                      className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50"
                    >
                      {snip.label}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                ref={promptTextareaRef}
                rows={4}
                value={manualPrompt}
                onChange={(e) => setManualPrompt(e.target.value)}
                placeholder="Skriv uppgiften här..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
            </div>

            {/* Visuell figurbyggare */}
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-950">
                  <Shapes className="h-4 w-4 text-indigo-600" />
                  <span>Visuell figurbyggare</span>
                </div>

                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      { id: 'none', label: 'Ingen' },
                      { id: 'graph', label: 'Graf / integral' },
                      { id: 'triangle', label: 'Triangel' },
                      { id: 'unit-circle', label: 'Enhetscirkel' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setFigureKind(opt.id);
                        setFigureJsonEditedManually(false);
                      }}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                        figureKind === opt.id
                          ? 'bg-indigo-600 text-white'
                          : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {figureKind === 'graph' && (
                <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      Funktion 1
                    </label>
                    <input
                      type="text"
                      value={graphFn}
                      onChange={(e) => {
                        setGraphFn(e.target.value);
                        setFigureJsonEditedManually(false);
                      }}
                      placeholder="t.ex. x^2 - 2*x"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      Etikett funktion 1
                    </label>
                    <input
                      type="text"
                      value={graphFnLabel}
                      onChange={(e) => {
                        setGraphFnLabel(e.target.value);
                        setFigureJsonEditedManually(false);
                      }}
                      placeholder="t.ex. f(x)"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      Funktion 2 (valfri)
                    </label>
                    <input
                      type="text"
                      value={graphFn2}
                      onChange={(e) => {
                        setGraphFn2(e.target.value);
                        setFigureJsonEditedManually(false);
                      }}
                      placeholder="t.ex. 2*x + 1"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      Etikett funktion 2
                    </label>
                    <input
                      type="text"
                      value={graphFn2Label}
                      onChange={(e) => {
                        setGraphFn2Label(e.target.value);
                        setFigureJsonEditedManually(false);
                      }}
                      placeholder="t.ex. g(x)"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-4 gap-1.5 sm:col-span-2">
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600">
                        x min
                      </label>
                      <input
                        type="number"
                        value={graphXMin}
                        onChange={(e) => {
                          setGraphXMin(Number(e.target.value));
                          setFigureJsonEditedManually(false);
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600">
                        x max
                      </label>
                      <input
                        type="number"
                        value={graphXMax}
                        onChange={(e) => {
                          setGraphXMax(Number(e.target.value));
                          setFigureJsonEditedManually(false);
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600">
                        y min
                      </label>
                      <input
                        type="number"
                        value={graphYMin}
                        onChange={(e) => {
                          setGraphYMin(Number(e.target.value));
                          setFigureJsonEditedManually(false);
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600">
                        y max
                      </label>
                      <input
                        type="number"
                        value={graphYMax}
                        onChange={(e) => {
                          setGraphYMax(Number(e.target.value));
                          setFigureJsonEditedManually(false);
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      Skugga area från x = (valfri)
                    </label>
                    <input
                      type="text"
                      value={graphShadeFrom}
                      onChange={(e) => {
                        setGraphShadeFrom(e.target.value);
                        setFigureJsonEditedManually(false);
                      }}
                      placeholder="t.ex. 0"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      Skugga area till x = (valfri)
                    </label>
                    <input
                      type="text"
                      value={graphShadeTo}
                      onChange={(e) => {
                        setGraphShadeTo(e.target.value);
                        setFigureJsonEditedManually(false);
                      }}
                      placeholder="t.ex. 2"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>

                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={graphPiTicks}
                      onChange={(e) => {
                        setGraphPiTicks(e.target.checked);
                        setFigureJsonEditedManually(false);
                      }}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                    />
                    <span>Visa π-gradering på x-axeln (trigonometri)</span>
                  </label>
                </div>
              )}

              {figureKind === 'triangle' && (
                <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      Etikett sida a
                    </label>
                    <input
                      type="text"
                      value={triSideA}
                      onChange={(e) => {
                        setTriSideA(e.target.value);
                        setFigureJsonEditedManually(false);
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      Etikett sida b
                    </label>
                    <input
                      type="text"
                      value={triSideB}
                      onChange={(e) => {
                        setTriSideB(e.target.value);
                        setFigureJsonEditedManually(false);
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      Etikett sida c
                    </label>
                    <input
                      type="text"
                      value={triSideC}
                      onChange={(e) => {
                        setTriSideC(e.target.value);
                        setFigureJsonEditedManually(false);
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      Etikett vinkel A
                    </label>
                    <input
                      type="text"
                      value={triAngleALabel}
                      onChange={(e) => {
                        setTriAngleALabel(e.target.value);
                        setFigureJsonEditedManually(false);
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 sm:col-span-2">
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600">
                        Proportion b
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={triGeomB}
                        onChange={(e) => {
                          setTriGeomB(Number(e.target.value));
                          setFigureJsonEditedManually(false);
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600">
                        Proportion c
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={triGeomC}
                        onChange={(e) => {
                          setTriGeomC(Number(e.target.value));
                          setFigureJsonEditedManually(false);
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600">
                        Vinkel A (°)
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={160}
                        value={triGeomAngleA}
                        onChange={(e) => {
                          setTriGeomAngleA(Number(e.target.value));
                          setFigureJsonEditedManually(false);
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                      />
                    </div>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={triRightAngle}
                      onChange={(e) => {
                        setTriRightAngle(e.target.checked);
                        setFigureJsonEditedManually(false);
                      }}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                    />
                    <span>Markera rät vinkel</span>
                  </label>
                </div>
              )}

              {figureKind === 'unit-circle' && (
                <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      Vinkel (grader)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={360}
                      value={unitAngleDeg}
                      onChange={(e) => {
                        setUnitAngleDeg(Number(e.target.value));
                        setFigureJsonEditedManually(false);
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      Vinkeletikett
                    </label>
                    <input
                      type="text"
                      value={unitAngleLabel}
                      onChange={(e) => {
                        setUnitAngleLabel(e.target.value);
                        setFigureJsonEditedManually(false);
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      Punktetikett
                    </label>
                    <input
                      type="text"
                      value={unitPointLabel}
                      onChange={(e) => {
                        setUnitPointLabel(e.target.value);
                        setFigureJsonEditedManually(false);
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
              )}

              {figureKind !== 'none' && (
                <div className="mt-3">
                  <div className="mb-1 flex items-center justify-between text-[11px] text-slate-600">
                    <span className="font-semibold">
                      Genererad <code>```figur</code>-specifikation (kan
                      finjusteras):
                    </span>
                    {figureJsonEditedManually && (
                      <button
                        type="button"
                        onClick={() => setFigureJsonEditedManually(false)}
                        className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline"
                      >
                        <RotateCcw className="h-3 w-3"/>
                        <span>Synka från fält</span>
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={5}
                    value={customFigureJson}
                    onChange={(e) => {
                      setCustomFigureJson(e.target.value);
                      setFigureJsonEditedManually(true);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white p-2 font-mono text-[11px] text-slate-800"
                  />
                </div>
              )}
            </div>

            {/* Kortfacit, Ledtråd, Lösning & Bedömning */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Kortfacit (för självrättning)
                </label>
                <input
                  type="text"
                  value={manualShortAnswer}
                  onChange={(e) => setManualShortAnswer(e.target.value)}
                  placeholder="t.ex. $x = 4$"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Ledtråd (valfri)
                </label>
                <input
                  type="text"
                  value={manualHint}
                  onChange={(e) => setManualHint(e.target.value)}
                  placeholder="t.ex. Använd produktregeln..."
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Fullständigt lösningsförslag
              </label>
              <textarea
                rows={3}
                value={manualSolution}
                onChange={(e) => setManualSolution(e.target.value)}
                placeholder="Steg-för-steg-lösning med LaTeX..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Bedömningsanvisning (valfri)
              </label>
              <input
                type="text"
                value={manualGrading}
                onChange={(e) => setManualGrading(e.target.value)}
                placeholder="t.ex. +1 E för godtagbar ansats, +1 C för korrekt slutsats."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* Höger: Live-förhandsgranskning */}
          <div className="flex flex-col justify-between space-y-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Eye className="h-4 w-4 text-indigo-600"/>
                  <span>Live-förhandsgranskning (elevvy)</span>
                </span>

                {liveFormulaIssues.length === 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                    <CheckCircle2 className="h-3 w-3"/>
                    <span>KaTeX OK</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-800">
                    <AlertTriangle className="h-3 w-3"/>
                    <span>{liveFormulaIssues[0].error}</span>
                  </span>
                )}
              </div>

              <PreviewErrorBoundary resetKey={`${liveManualTask.prompt}-${figureKind}`}>
                <TaskCard index={0} showCourseBadge task={liveManualTask}/>
              </PreviewErrorBoundary>
            </div>

            <div className="space-y-3 border-t border-slate-200 pt-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-purple-200 bg-purple-50 px-3 py-1.5 text-xs font-semibold text-purple-950">
                <input
                  type="checkbox"
                  checked={manualExamOnly}
                  onChange={(e) => setManualExamOnly(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-purple-300 text-purple-600"
                />
                <EyeOff className="h-3.5 w-3.5 text-purple-600" />
                <span>Endast provbank (dold för elever tills du frisläpper den)</span>
              </label>
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-semibold text-slate-600">
                  Även i kurser:
                </span>
                {COURSE_CATALOG.filter((c) => c.id !== targetCourse).map(
                  (c) => {
                    const checked = manualExtraCourses.includes(c.id);
                    return (
                      <label
                        key={c.id}
                        className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-0.5 font-medium transition ${
                          checked
                            ? 'border-indigo-300 bg-indigo-50 text-indigo-900'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setManualExtraCourses((prev) =>
                              checked
                                ? prev.filter((x) => x !== c.id)
                                : [...prev, c.id]
                            )
                          }
                          className="h-3 w-3 rounded border-slate-300 text-indigo-600"
                        />
                        <span>{c.shortTitle}</span>
                      </label>
                    );
                  }
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleDownloadManualMarkdown}
                disabled={!manualPrompt.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5"/>
                <span>Ladda ner .md</span>
              </button>

              <button
                type="button"
                onClick={handleSendManualToPreview}
                disabled={manualSaving || !manualPrompt.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-white px-3.5 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-50 disabled:opacity-50"
              >
                <PlusCircle className="h-3.5 w-3.5"/>
                <span>Lägg i importlista</span>
              </button>

              <button
                type="button"
                onClick={handleSaveManualDirectly}
                disabled={
                  manualSaving ||
                  !manualPrompt.trim() ||
                  liveFormulaIssues.length > 0
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5"/>
                <span>
                  {manualSaving
                    ? 'Sparar i Supabase...'
                    : 'Spara uppgift i Supabase'}
                </span>
              </button>
            </div>
          </div>
        </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* FLIK 3: KLISTRA IN / EXPORTERA MARKDOWN                             */}
      {/* =================================================================== */}
      {activeTab === 'markdown' && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500">
              Klistra in färdigformaterade uppgifter, ladda upp en{' '}
              <code>.md</code>-fil för förhandsgranskning eller ladda ner
              innehållet som en <code>.md</code>-fil.
            </p>
            <button
              type="button"
              onClick={handleCopyPromptTemplate}
              className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-800"
            >
              {copiedPrompt ? (
                <Check className="h-3.5 w-3.5"/>
              ) : (
                <Copy className="h-3.5 w-3.5"/>
              )}
              <span>{copiedPrompt ? 'Mall kopierad!' : 'Kopiera AI-mall'}</span>
            </button>
          </div>

          <div className="max-w-xs">
            <label className="mb-1 block text-xs font-semibold text-indigo-950">
              Hjälpmedel vid import
            </label>
            <select
              value={importCalculatorMode}
              onChange={(e) =>
                onImportCalculatorModeChange(
                  e.target.value as 'default' | 'allowed' | 'forbidden'
                )
              }
              disabled={busy}
              className="w-full rounded-xl border border-indigo-200 bg-indigo-50/50 px-3 py-2 text-xs font-semibold text-indigo-950 focus:border-indigo-500 focus:bg-white focus:outline-none disabled:opacity-60"
            >
              <option value="default">Enligt delprov (A = nej, B/C = ja)</option>
              <option value="allowed">Miniräknare tillåten</option>
              <option value="forbidden">Ej miniräknare</option>
            </select>
          </div>

          <textarea
            value={markdownInput}
            onChange={(e) => onMarkdownInputChange(e.target.value)}
            rows={6}
            disabled={busy}
            placeholder="Klistra in uppgifter (t.ex. ### Uppgift 1 | Delprov B | ...)..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 font-mono text-xs text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none disabled:opacity-60"
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onPreviewTextImport}
              disabled={busy || !markdownInput.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Eye className="h-3.5 w-3.5"/>
              <span>Förhandsgranska import</span>
            </button>

            <label
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 ${
                busy ? 'pointer-events-none opacity-50' : ''
              }`}
            >
              <Upload className="h-3.5 w-3.5"/>
              <span>Ladda upp .md-fil</span>
              <input
                type="file"
                accept=".md,.txt"
                onChange={onFileUpload}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={() => {
                if (!markdownInput.trim()) return;
                const filename = getDefaultMdFilename();
                downloadMarkdownFile(
                  filename,
                  upgradeLegacyFigureBlocks(markdownInput.trim())
                );
                onStatusMsg(`Laddade ner ${filename}!`);
              }}
              disabled={!markdownInput.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5"/>
              <span>Ladda ner .md</span>
            </button>
          </div>
        </div>
      )}

      {teacherGuideOpen && (
        <Suspense fallback={null}>
          <GuideModal isOpen={teacherGuideOpen} onClose={() => setTeacherGuideOpen(false)}
            role="teacher"
          />
        </Suspense>
      )}
    </div>
  );
}