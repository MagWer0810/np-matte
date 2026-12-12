import { useEffect, useMemo, useState } from 'react';
import { X, BookOpen, Search, Filter, Sparkles } from 'lucide-react';
import {
  COURSE_CATALOG,
  DEFAULT_COURSE,
  type CourseName,
} from '../types';
import {
  FORMULA_BY_COURSE,
  findRelevantFormulaSections,
  isFormulaItemRelevantToSubtopic,
} from '../lib/formulaData';
import MathText from './MathText';

interface Props {
  open: boolean;
  onClose: () => void;
  course?: CourseName;
  initialTopic?: string;
  initialSubtopic?: string;
}

export default function FormulaModal({
  open,
  onClose,
  course,
  initialTopic,
  initialSubtopic,
}: Props) {
  const initialCourse = course ?? DEFAULT_COURSE;
  const [activeCourse, setActiveCourse] = useState<CourseName>(initialCourse);
  const [filterToTopic, setFilterToTopic] = useState<boolean>(
    Boolean(initialTopic)
  );
  const [searchQuery, setSearchQuery] = useState<string>('');

  useEffect(() => {
    if (!open) return;
    setActiveCourse(course ?? DEFAULT_COURSE);
    setFilterToTopic(Boolean(initialTopic));
    setSearchQuery('');
  }, [course, initialTopic, open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const allCourseSections = useMemo(
    () => FORMULA_BY_COURSE[activeCourse] ?? [],
    [activeCourse]
  );

  const topicMatchedSections = useMemo(() => {
    if (!initialTopic || activeCourse !== (course ?? DEFAULT_COURSE)) {
      return allCourseSections;
    }
    return findRelevantFormulaSections(
      activeCourse,
      initialTopic,
      initialSubtopic
    );
  }, [allCourseSections, activeCourse, course, initialTopic, initialSubtopic]);

  const canFilterByTopic =
    Boolean(initialTopic) &&
    activeCourse === (course ?? DEFAULT_COURSE) &&
    topicMatchedSections.length > 0 &&
    topicMatchedSections.length < allCourseSections.length;

  const displayedSections = useMemo(() => {
    const baseSections =
      filterToTopic && canFilterByTopic
        ? topicMatchedSections
        : allCourseSections;

    const q = searchQuery.trim().toLowerCase();
    if (!q) return baseSections;

    return baseSections
      .map((sec) => {
        const titleMatches = sec.title.toLowerCase().includes(q);
        if (titleMatches) return sec;
        const filteredItems = sec.items.filter(
          (item) =>
            item.name.toLowerCase().includes(q) ||
            item.formula.toLowerCase().includes(q) ||
            (item.note && item.note.toLowerCase().includes(q))
        );
        return { ...sec, items: filteredItems };
      })
      .filter((sec) => sec.items.length > 0);
  }, [
    filterToTopic,
    canFilterByTopic,
    topicMatchedSections,
    allCourseSections,
    searchQuery,
  ]);

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="border-b border-slate-200 bg-slate-50 px-6 py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <BookOpen className="h-5 w-5 shrink-0 text-indigo-600" />
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Formelblad – {activeCourse}
                </h2>
                <p className="text-xs text-slate-500">
                  Sammanställning av centrala samband för nationella provet
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Stäng formelblad"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {COURSE_CATALOG.map((c) => {
                const isSelected = c.id === activeCourse;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setActiveCourse(c.id);
                      setFilterToTopic(c.id === (course ?? DEFAULT_COURSE));
                    }}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      isSelected
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {c.shortTitle}
                  </button>
                );
              })}
            </div>

            <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Sök formel (t.ex. pq, kedjeregeln)..."
                className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pr-7 pl-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Rensa sökning"
                  className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {canFilterByTopic && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/80 px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5 text-indigo-950">
                <Filter className="h-3.5 w-3.5 text-indigo-600" />
                {filterToTopic ? (
                  <span>
                    Visar formler för uppgiftens område:{' '}
                    <strong>{initialTopic}</strong>
                    {initialSubtopic && initialSubtopic !== initialTopic && (
                      <>
                        {' '}
                        · Moment: <strong>{initialSubtopic}</strong>
                      </>
                    )}
                  </span>
                ) : (
                  <span>
                    Visar hela formelbladet för <strong>{activeCourse}</strong>{' '}
                    ({allCourseSections.length} avsnitt)
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setFilterToTopic(!filterToTopic)}
                className="rounded-lg border border-indigo-300 bg-white px-2.5 py-1 font-semibold text-indigo-700 transition hover:bg-indigo-100"
              >
                {filterToTopic
                  ? `Visa hela formelbladet (${allCourseSections.length} avsnitt)`
                  : `Filtrera på ${initialTopic}`}
              </button>
            </div>
          )}
        </div>

        <div className="space-y-6 overflow-y-auto p-6">
          {displayedSections.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              Inga formler matchade sökningen ”{searchQuery}”.
            </div>
          ) : (
            displayedSections.map((section) => (
              <div key={section.title} className="space-y-3">
                <h3 className="border-b border-slate-200 pb-1.5 text-sm font-bold uppercase tracking-wider text-indigo-700">
                  {section.title}
                </h3>
                <div className="grid gap-3 md:grid-cols-2">
                  {section.items.map((item) => {
                    const isHighlighted =
                      activeCourse === (course ?? DEFAULT_COURSE) &&
                      isFormulaItemRelevantToSubtopic(item, initialSubtopic);

                    return (
                      <div
                        key={item.name}
                        className={`min-w-0 rounded-xl border p-3.5 transition ${
                          isHighlighted
                            ? 'border-indigo-300 bg-indigo-50/50 ring-1 ring-indigo-200/70'
                            : 'border-slate-200 bg-slate-50/60'
                        }`}
                      >
                        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5 text-xs font-semibold text-slate-700">
                          <MathText text={item.name} />
                          {isHighlighted && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                              <Sparkles className="h-2.5 w-2.5" />
                              <span>Relevant för momentet</span>
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 text-sm text-slate-900 [&_.katex-display]:my-1.5 [&_.katex-display]:overflow-x-auto [&_.katex-display]:overflow-y-hidden [&_.katex-display]:py-0.5">
                          <MathText text={item.formula} block />
                        </div>
                        {item.note && (
                          <p className="mt-1.5 text-xs text-slate-500">
                            <MathText text={item.note} />
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}