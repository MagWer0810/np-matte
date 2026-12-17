import {
    COURSE_CATALOG,
    getCourseShortIdPrefix,
    type CourseName,
    type MathTask,
  } from '../types';
  import { getFormulasForTask } from '../data/formulaSheets';
  function getTaskShortCode(taskOrId: MathTask | string): string {
    const rawId =
      typeof taskOrId === 'string' ? taskOrId : taskOrId?.id ?? '';
    const cleaned = rawId.replace(/[^a-zA-Z0-9]/g, '');
    return (cleaned.slice(-5) || rawId || '0000').toUpperCase();
  }
  
  export function formatTaskShortId(taskOrId: MathTask | string): string {
    const shortCode = getTaskShortCode(taskOrId);
  
    if (typeof taskOrId === 'object' && taskOrId?.course) {
      const prefix = getCourseShortIdPrefix(taskOrId.course);
      if (prefix) {
        return `${prefix}-${shortCode}`;
      }
    }
  
    return `#${shortCode}`;
  }
  
  function courseMatchesQuery(
    course: CourseName,
    shortCode: string,
    q: string
  ): boolean {
    const def = COURSE_CATALOG.find((c) => c.id === course);
    if (!def) {
      return course.toLowerCase().includes(q);
    }
    const courseShortId = `${def.shortIdPrefix}-${shortCode}`.toLowerCase();
    return (
      courseShortId.includes(q) ||
      def.id.toLowerCase().includes(q) ||
      def.shortTitle.toLowerCase().includes(q) ||
      def.badge.toLowerCase().includes(q)
    );
  }
  
  export function matchesTaskSearch(task: MathTask, rawQuery: string): boolean {
    const q = rawQuery.trim().toLowerCase();
    if (!q) return true;
  
    const shortCode = getTaskShortCode(task);
    const shortId = formatTaskShortId(task).toLowerCase();
    const rawId = (task.id ?? '').toLowerCase();
    const courses: CourseName[] = [
      ...(task.course ? [task.course] : []),
      ...(Array.isArray(task.extraCourses) ? task.extraCourses : []),
    ];
    const coursesMatch = courses.some((c) =>
      courseMatchesQuery(c, shortCode, q)
    );
    const prompt = (task.prompt ?? '').toLowerCase();
    const topic = (task.topic ?? '').toLowerCase();
    const subtopic = (task.subtopic ?? '').toLowerCase();
  
    return (
      shortId.includes(q) ||
      rawId.includes(q) ||
      coursesMatch ||
      prompt.includes(q) ||
      topic.includes(q) ||
      subtopic.includes(q)
    );
  }
  // ============================================================================
// FORMELBLAD: SMART MATCHNING & UPPDELNING AV FLERA FORMLER
// ============================================================================

type FormulaSheetResult = ReturnType<typeof getFormulasForTask>;
type FormulaSectionEntry = FormulaSheetResult['allCourseSections'][number];

const TOPIC_KEYWORD_GROUPS: Array<{
  triggers: string[];
  sectionPatterns: string[];
}> = [
  {
    triggers: ['integral', 'primitiv', 'rotationsvolym'],
    sectionPatterns: ['integral', 'primitiv'],
  },
  {
    triggers: ['derivata', 'derivering', 'ändringskvot', 'extrempunkt'],
    sectionPatterns: ['derivata', 'ändringskvot'],
  },
  {
    triggers: ['trigonometri', 'enhetscirkel', 'sinussats', 'cosinussats', 'areasats'],
    sectionPatterns: ['trigonometri'],
  },
  {
    triggers: ['geometri', 'randvinkel', 'likformig', 'pythagoras', 'volym'],
    sectionPatterns: ['geometri'],
  },
  {
    triggers: ['algebra', 'polynom', 'rationell', 'ekvation', 'potens', 'logaritm'],
    sectionPatterns: ['algebra', 'ekvation', 'potens', 'logaritm'],
  },
  {
    triggers: ['funktion', 'rät linje', 'räta linjen', 'andragrad', 'exponential'],
    sectionPatterns: ['funktion', 'räta linjen'],
  },
  {
    triggers: ['sannolikhet', 'statistik', 'kombinatorik', 'normalfördelning'],
    sectionPatterns: ['sannolikhet', 'statistik'],
  },
  {
    triggers: ['tal', 'procent', 'talföljd', 'aritmetisk', 'geometrisk'],
    sectionPatterns: ['tal', 'talföljd'],
  },
  {
    triggers: ['vektor'],
    sectionPatterns: ['vektor'],
  },
  {
    triggers: ['komplex'],
    sectionPatterns: ['komplex'],
  },
];

export function resolveFormulaSectionsForTask(
  task: MathTask,
  displayTopic: string
): FormulaSheetResult {
  const byDisplay = getFormulasForTask(
    task.course,
    displayTopic,
    task.subtopic
  );
  const byRaw =
    task.topic && task.topic !== displayTopic
      ? getFormulasForTask(task.course, task.topic, task.subtopic)
      : byDisplay;

  const allSections =
    byDisplay.allCourseSections.length > 0
      ? byDisplay.allCourseSections
      : byRaw.allCourseSections;

  if (allSections.length === 0) {
    return byDisplay;
  }

  const queryText = `${task.topic ?? ''} ${displayTopic} ${task.subtopic ?? ''}`.toLowerCase();

  // Poängsätt avsnitt baserat på rubrik och nyckelord
  const scored: Array<{ section: FormulaSectionEntry; score: number }> =
    allSections.map((sec) => {
      const titleLower = `${sec.title ?? ''} ${sec.id ?? ''}`.toLowerCase();
      let score = 0;

      for (const group of TOPIC_KEYWORD_GROUPS) {
        const queryMatches = group.triggers.some((t) => queryText.includes(t));
        const sectionMatches = group.sectionPatterns.some((p) =>
          titleLower.includes(p)
        );
        if (queryMatches && sectionMatches) {
          score += 10;
        }
      }

      // Direkt ordöverlapp mellan uppgiftens område och avsnittsrubriken
      const words = queryText
        .split(/[^a-zåäö0-9]+/i)
        .filter((w) => w.length >= 4 && !['och', 'med', 'för', 'nivå'].includes(w));
      for (const w of words) {
        if (titleLower.includes(w)) {
          score += 5;
        }
      }

      return { section: sec, score };
    });

  const bestScore = Math.max(...scored.map((s) => s.score));
  if (bestScore > 0) {
    const matched = scored
      .filter((s) => s.score === bestScore)
      .map((s) => s.section);
    return {
      ...byDisplay,
      allCourseSections: allSections,
      matchedSections: matched,
    };
  }

  // Om rått ämnesnamn gav ett mer specifikt resultat än fallbacken (avsnitt 0), använd det
  const firstId = allSections[0]?.id;
  const rawIsFallback =
    byRaw.matchedSections.length === 1 &&
    byRaw.matchedSections[0]?.id === firstId;
  if (!rawIsFallback && byRaw.matchedSections.length > 0) {
    return byRaw;
  }

  return byDisplay;
}

export function splitFormulaItemEquations(rawTex: string): string[] {
  const trimmed = rawTex.trim();
  if (!trimmed) return [];

  // Ta bort yttre $...$ om hela strängen är ett enda matematikblock
  const isSingleDollarBlock =
    trimmed.startsWith('$') &&
    trimmed.endsWith('$') &&
    !trimmed.startsWith('$$') &&
    trimmed.indexOf('$', 1) === trimmed.length - 1;

  const inner = isSingleDollarBlock ? trimmed.slice(1, -1).trim() : trimmed;

  // Dela vid kommatecken på toppnivå (utanför {...}, (...), [...]) när efterföljande del är en ny ekvation
  const parts: string[] = [];
  let braceDepth = 0;
  let parenDepth = 0;
  let bracketDepth = 0;
  let current = '';

  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (ch === '{') braceDepth++;
    else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
    else if (ch === '(') parenDepth++;
    else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
    else if (ch === '[') bracketDepth++;
    else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);

    if (
      ch === ',' &&
      braceDepth === 0 &&
      parenDepth === 0 &&
      bracketDepth === 0
    ) {
      const rest = inner.slice(i + 1).trim();
      const cleanedRest = rest.replace(/^\\(?:quad|qquad|,|;|\s)+/, '');
      // Dela bara om nästa del också innehåller ett likhets-/ekvivalenstecken
      if (/(?:=|\\approx|\\Leftrightarrow|\\Rightarrow)/.test(cleanedRest)) {
        const partCleaned = current
          .replace(/\\(?:quad|qquad|,|;|\s)+$/g, '')
          .trim();
        if (partCleaned) {
          parts.push(partCleaned);
        }
        current = '';
        continue;
      }
    }

    current += ch;
  }

  const tail = current.replace(/\\(?:quad|qquad|,|;|\s)+$/g, '').trim();
  if (tail) {
    parts.push(tail);
  }

  if (parts.length <= 1) {
    return [trimmed];
  }

  return parts.map((p) => {
    const cleanPart = p.replace(/^\\(?:quad|qquad|,|;|\s)+/, '').trim();
    if (cleanPart.startsWith('$') && cleanPart.endsWith('$')) {
      return cleanPart;
    }
    return `$${cleanPart.replace(/^\$+|\$+$/g, '')}$`;
  });
}