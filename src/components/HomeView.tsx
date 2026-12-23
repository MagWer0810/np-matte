import { useRef } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  Cloud,
  Dumbbell,
  GraduationCap,
  Layers,
  Lock,
  PenTool,
} from 'lucide-react';
import { COURSE_CATALOG, type CourseName } from '../types';
import {
  getBuiltinTemplateCountForCourse,
  TASK_TEMPLATES,
} from '../lib/generator';

interface Props {
  sharedTasksCount: number;
  taskCountsByCourse: Record<string, number>;
  onSelectCourse: (
    course: CourseName,
    targetTab?: 'training' | 'diagnos' | 'exam'
  ) => void;
  onOpenProgress: () => void;
  onOpenFormula: () => void;
  onOpenBank: () => void;
}

export default function HomeView({
  sharedTasksCount,
  taskCountsByCourse,
  onSelectCourse,
  onOpenProgress,
  onOpenFormula,
  onOpenBank,
}: Props) {
  const coursesSectionRef = useRef<HTMLElement | null>(null);

  const scrollToCourses = () => {
    coursesSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="space-y-6">
      {/* Hero-sektion: Vad plattformen går ut på */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
              Gymnasiets matematik · Ämnesplan Gy25
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              En samlad plattform för att träna inför nationella proven i
              matematik
            </h2>
            <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
              Den här sidan är byggd för både elever och lärare på gymnasiet.
              Här kan du öva på NP-liknande uppgifter uppdelade efter kurs,
              delprov och betygsnivå (E, C och A), arbeta i det inbyggda
              kladdblocket med digitala verktyg och genomföra tidsbegränsade
              slutprov med bedömningsanvisningar.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={scrollToCourses}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
              >
                <Layers className="h-4 w-4" />
                <span>Välj kurs och börja</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onOpenProgress}
                className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm font-semibold text-indigo-800 transition hover:bg-indigo-100"
              >
                <BarChart3 className="h-4 w-4 text-indigo-600" />
                <span>Min studiestatistik</span>
              </button>
              <button
                type="button"
                onClick={onOpenFormula}
                className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-950 transition hover:bg-amber-100"
              >
                <BookOpen className="h-4 w-4 text-amber-600" />
                <span>Öppna formelblad</span>
              </button>
            </div>
          </div>

          {/* Översiktskort över uppgiftsbanken */}
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-5 sm:w-68 lg:shrink-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-indigo-700">
              <Cloud className="h-4 w-4" />
              <span>Gemensam uppgiftsbank</span>
            </div>
            <div className="mt-2 text-3xl font-bold text-indigo-950">
              {sharedTasksCount + TASK_TEMPLATES.length}
            </div>
            <div className="mt-1 text-xs font-medium text-indigo-900/80">
              NP-liknande uppgifter tillgängliga
              {TASK_TEMPLATES.length > 0 && (
                <span className="block text-[11px] font-normal text-indigo-800/80">
                  ({sharedTasksCount} i molnet + {TASK_TEMPLATES.length} inbyggda mallar)
                </span>
              )}
            </div>
            <div className="mt-3 space-y-1 border-t border-indigo-200/70 pt-2.5 text-[11px] text-indigo-900/80">
              <div className="flex justify-between">
                <span>Kurser i plattformen:</span>
                <span className="font-bold">
                  {COURSE_CATALOG.length} st (1b – Fördjupning)
                </span>
              </div>
              <div className="flex justify-between">
                <span>Provdelar:</span>
                <span className="font-bold">Delprov A & B</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Så fungerar sidan – 3 pelare */}
      <section className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <Dumbbell className="h-5 w-5" />
          </div>
          <h3 className="text-sm font-bold text-slate-900">
            1. Riktad mängdträning
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Filtrera uppgifter på specifikt ämnesområde, delprov (med eller utan
            digitala verktyg) samt kravnivå E, C eller A. Perfekt inför prov
            eller omprov.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <PenTool className="h-5 w-5" />
          </div>
          <h3 className="text-sm font-bold text-slate-900">
            2. Inbyggt kladdblock & grafritare
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Varje uppgift har ett digitalt kladdblock med matematikeditor,
            skissblock och grafritare. På delprov utan räknare döljs de
            digitala hjälpmedlen automatiskt.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
            <GraduationCap className="h-5 w-5" />
          </div>
          <h3 className="text-sm font-bold text-slate-900">
            3. Diagnos, slutprov & bedömningsstöd
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Kör en kursdiagnos för att hitta kunskapsluckor eller simulera hela
            delprov med nedräkningstimer, steg-för-steg-lösningar och tydliga
            E/C/A-poäng.
          </p>
        </div>
      </section>

      {/* Alla kurser */}
      <section ref={coursesSectionRef} className="space-y-4">
        <div>
          <h3 className="text-lg font-bold text-slate-900">
            Välj kurs att träna i
          </h3>
          <p className="text-xs text-slate-600">
            Klicka på en kurs nedan för att öppna träningsläget, göra en
            kursdiagnos eller starta ett simulerat slutprov.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
        {COURSE_CATALOG.map((course) => {
            const cloudCount = taskCountsByCourse[course.id] ?? 0;
            const builtinCount = getBuiltinTemplateCountForCourse(course.id);
            const totalInCourse = cloudCount + builtinCount;

            return (
              <div
                key={course.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300 hover:shadow-md"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                      {course.badge} · Gy25
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        totalInCourse > 0
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {totalInCourse > 0
                        ? builtinCount > 0
                          ? `${cloudCount} + ${builtinCount} mallar`
                          : `${cloudCount} uppgifter`
                        : 'Fylls på inom kort'}
                    </span>
                  </div>

                  <h4 className="mt-2.5 text-base font-bold text-slate-900">
                    {course.id}
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {course.description}
                  </p>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {course.topics.map((topic) => (
                      <span
                        key={topic.title}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                      >
                        {topic.title}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => onSelectCourse(course.id, 'training')}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700"
                  >
                    <Dumbbell className="h-3.5 w-3.5" />
                    <span>Träna</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectCourse(course.id, 'diagnos')}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-800 transition hover:bg-indigo-100"
                  >
                    <ClipboardCheck className="h-3.5 w-3.5 text-indigo-600" />
                    <span>Diagnos</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectCourse(course.id, 'exam')}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-50"
                  >
                    <GraduationCap className="h-3.5 w-3.5 text-indigo-600" />
                    <span>
                      {course.hasNationalExam ? 'Slutprov' : 'Övningsprov'}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Lärarinformation */}
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-slate-700 shadow-xs">
            <Lock className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-slate-900">
              För lärare: Lärarläge & uppgiftsbank
            </h4>
            <p className="mt-0.5 text-xs text-slate-600">
              Under <strong>Lärarläge</strong> i menyn kan du låsa upp
              uppgiftsbanken med lärarkod för att importera nya uppgifter i
              Markdown-format, granska lösningsförslag och hantera kursernas
              innehåll.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenBank}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-100"
        >
          <span>Öppna lärarläge</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </section>
    </div>
  );
}