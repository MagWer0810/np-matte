import { useMemo, useState } from 'react';
import { Calculator, Save, X } from 'lucide-react';
import {
  COURSE_CATALOG,
  DEFAULT_COURSE,
  isCalculatorAllowed,
  normalizeExamPart,
  type CourseName,
  type MathTask,
} from '../types';
import {
  getSubtopicsForTopic,
  getTaskSubtopic,
} from '../lib/subtopicClassifier';
import type { TaskWithHint } from './TaskCard';

interface Props {
  task: TaskWithHint;
  shortId: string;
  onSave: (updatedTask: TaskWithHint) => Promise<void>;
  onCancel: () => void;
}

const AUTO_SUBTOPIC_VALUE = '__AUTO__';
const CUSTOM_SUBTOPIC_VALUE = '__CUSTOM__';

export default function TaskEditForm({
  task,
  shortId,
  onSave,
  onCancel,
}: Props) {
  const initialCourse = task.course || DEFAULT_COURSE;
  const initialPresetList = getSubtopicsForTopic(task.topic, initialCourse);
  const initialSavedSub = (task.subtopic ?? '').trim();

  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');
  const [editCourse, setEditCourse] = useState<CourseName>(initialCourse);
  const [editTopic, setEditTopic] = useState(task.topic);
  const [editSubtopicChoice, setEditSubtopicChoice] = useState<string>(() => {
    if (!initialSavedSub) return AUTO_SUBTOPIC_VALUE;
    if (initialPresetList.includes(initialSavedSub)) return initialSavedSub;
    return CUSTOM_SUBTOPIC_VALUE;
  });
  const [editCustomSubtopic, setEditCustomSubtopic] = useState<string>(() => {
    if (!initialSavedSub || initialPresetList.includes(initialSavedSub)) {
      return '';
    }
    return initialSavedSub;
  });
  const [editPart, setEditPart] = useState(normalizeExamPart(task.part));
  const [editLevel, setEditLevel] = useState<'E' | 'C' | 'A'>(task.level);
  const [editCalculatorAllowed, setEditCalculatorAllowed] = useState<boolean>(
    isCalculatorAllowed(task)
  );
  const [editPointsE, setEditPointsE] = useState(task.points.e);
  const [editPointsC, setEditPointsC] = useState(task.points.c);
  const [editPointsA, setEditPointsA] = useState(task.points.a);
  const [editPrompt, setEditPrompt] = useState(task.prompt);
  const [editHint, setEditHint] = useState(task.hint || '');
  const [editShortAnswer, setEditShortAnswer] = useState(task.shortAnswer);
  const [editSolution, setEditSolution] = useState(task.solution);
  const [editGrading, setEditGrading] = useState(task.grading);

  const editAvailableSubtopics = useMemo(
    () => getSubtopicsForTopic(editTopic, editCourse),
    [editTopic, editCourse]
  );

  const editAutoSubtopicPreview = useMemo(
    () =>
      getTaskSubtopic({
        course: editCourse,
        topic: editTopic,
        subtopic: undefined,
        prompt: editPrompt,
        solution: editSolution,
        shortAnswer: editShortAnswer,
      }),
    [editCourse, editTopic, editPrompt, editSolution, editShortAnswer]
  );

  const editCourseObj =
    COURSE_CATALOG.find((c) => c.id === editCourse) ?? COURSE_CATALOG[3];

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editPrompt.trim()) {
      setEditError('Uppgiftstexten får inte vara tom.');
      return;
    }

    let resolvedEditedSubtopic: string | undefined;
    if (editSubtopicChoice === AUTO_SUBTOPIC_VALUE) {
      resolvedEditedSubtopic = undefined;
    } else if (editSubtopicChoice === CUSTOM_SUBTOPIC_VALUE) {
      resolvedEditedSubtopic = editCustomSubtopic.trim() || undefined;
    } else {
      resolvedEditedSubtopic = editSubtopicChoice.trim() || undefined;
    }

    setSavingEdit(true);
    setEditError('');
    try {
      const updatedTask: TaskWithHint = {
        ...task,
        course: editCourse,
        topic: editTopic,
        subtopic: resolvedEditedSubtopic,
        part: editPart as MathTask['part'],
        level: editLevel,
        calculatorAllowed: editCalculatorAllowed,
        points: {
          e: Math.max(0, Number(editPointsE) || 0),
          c: Math.max(0, Number(editPointsC) || 0),
          a: Math.max(0, Number(editPointsA) || 0),
        },
        prompt: editPrompt.trim(),
        hint: editHint.trim() || undefined,
        shortAnswer: editShortAnswer.trim(),
        solution: editSolution.trim(),
        grading: editGrading.trim(),
      };
      await onSave(updatedTask);
      onCancel();
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'Kunde inte spara ändringarna.'
      );
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <form
      onSubmit={handleSaveEdit}
      className="space-y-4 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4"
    >
      <div className="flex items-center justify-between border-b border-indigo-200/70 pb-2">
        <span className="text-xs font-bold uppercase tracking-wide text-indigo-900">
          Redigerar uppgift #{shortId}
        </span>
        <button
          type="button"
          onClick={onCancel}
          disabled={savingEdit}
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <X className="h-4 w-4" />
          Avbryt
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-700">
            Kurs
          </label>
          <select
            value={editCourse}
            onChange={(e) => {
              const nextCourse = e.target.value as CourseName;
              setEditCourse(nextCourse);
              const found = COURSE_CATALOG.find((c) => c.id === nextCourse);
              if (found && !found.topics.some((t) => t.title === editTopic)) {
                setEditTopic(found.topics[0]?.title ?? editTopic);
                setEditSubtopicChoice(AUTO_SUBTOPIC_VALUE);
                setEditCustomSubtopic('');
              }
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
          >
            {COURSE_CATALOG.map((c) => (
              <option key={c.id} value={c.id}>
                {c.shortTitle}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-700">
            Ämnesområde
          </label>
          <select
            value={editTopic}
            onChange={(e) => {
              setEditTopic(e.target.value);
              if (editSubtopicChoice !== CUSTOM_SUBTOPIC_VALUE) {
                setEditSubtopicChoice(AUTO_SUBTOPIC_VALUE);
              }
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
          >
            {editCourseObj.topics.map((t) => (
              <option key={t.title} value={t.title}>
                {t.title}
              </option>
            ))}
            {!editCourseObj.topics.some((t) => t.title === editTopic) && (
              <option value={editTopic}>{editTopic}</option>
            )}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-semibold text-sky-900">
            Moment
          </label>
          <select
            value={editSubtopicChoice}
            onChange={(e) => setEditSubtopicChoice(e.target.value)}
            className="w-full rounded-lg border border-sky-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
          >
            <option value={AUTO_SUBTOPIC_VALUE}>
              Automatiskt ({editAutoSubtopicPreview})
            </option>
            {editAvailableSubtopics.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
            <option value={CUSTOM_SUBTOPIC_VALUE}>
              + Skriv eget moment...
            </option>
          </select>
          {editSubtopicChoice === CUSTOM_SUBTOPIC_VALUE && (
            <input
              type="text"
              value={editCustomSubtopic}
              onChange={(e) => setEditCustomSubtopic(e.target.value)}
              placeholder="Ange momentets namn..."
              className="mt-1.5 w-full rounded-lg border border-sky-300 bg-white px-2.5 py-1 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
            />
          )}
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-700">
            Delprov & Nivå
          </label>
          <div className="flex gap-1.5">
            <select
              value={editPart}
              onChange={(e) => {
                const nextPart = e.target.value as MathTask['part'];
                setEditPart(nextPart);
                setEditCalculatorAllowed(nextPart === 'Delprov B');
              }}
              className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium"
            >
              <option value="Delprov A">Delprov A</option>
              <option value="Delprov B">Delprov B</option>
            </select>
            <select
              value={editLevel}
              onChange={(e) =>
                setEditLevel(e.target.value as 'E' | 'C' | 'A')
              }
              className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold"
            >
              <option value="E">E</option>
              <option value="C">C</option>
              <option value="A">A</option>
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-700">
            Poäng (E / C / A)
          </label>
          <div className="grid grid-cols-3 gap-1.5">
            <input
              type="number"
              min={0}
              max={10}
              value={editPointsE}
              onChange={(e) => setEditPointsE(Number(e.target.value))}
              aria-label="E-poäng"
              className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-xs"
            />
            <input
              type="number"
              min={0}
              max={10}
              value={editPointsC}
              onChange={(e) => setEditPointsC(Number(e.target.value))}
              aria-label="C-poäng"
              className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-xs"
            />
            <input
              type="number"
              min={0}
              max={10}
              value={editPointsA}
              onChange={(e) => setEditPointsA(Number(e.target.value))}
              aria-label="A-poäng"
              className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-xs"
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
        <div className="flex items-center gap-2 text-xs text-slate-700">
          <Calculator className="h-4 w-4 text-teal-700" />
          <span className="font-semibold">
            Hjälpmedel (miniräknare / grafritare):
          </span>
        </div>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setEditCalculatorAllowed(true)}
            className={`rounded-lg border px-3 py-1 text-xs font-semibold transition ${
              editCalculatorAllowed
                ? 'border-teal-600 bg-teal-600 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Miniräknare tillåten
          </button>
          <button
            type="button"
            onClick={() => setEditCalculatorAllowed(false)}
            className={`rounded-lg border px-3 py-1 text-xs font-semibold transition ${
              !editCalculatorAllowed
                ? 'border-slate-700 bg-slate-700 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Ej miniräknare
          </button>
        </div>
      </div>

      <div>
        <label className="mb-1 block text-[11px] font-semibold text-slate-700">
          Uppgiftstext (LaTeX med $...$ eller $$...$$)
        </label>
        <textarea
          rows={4}
          value={editPrompt}
          onChange={(e) => setEditPrompt(e.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white p-2.5 font-mono text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
        />
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-700">
            Ledtråd (använd || för två steg, annars skapas steg 2 automatiskt)
          </label>
          <input
            type="text"
            value={editHint}
            onChange={(e) => setEditHint(e.target.value)}
            placeholder="t.ex. Använd kedjeregeln || Sätt y = f(g(x))..."
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-700">
            Kortfacit
          </label>
          <input
            type="text"
            value={editShortAnswer}
            onChange={(e) => setEditShortAnswer(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
          />
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-700">
            Utförligt lösningsförslag
          </label>
          <textarea
            rows={4}
            value={editSolution}
            onChange={(e) => setEditSolution(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white p-2.5 font-mono text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-700">
            Bedömningsanvisning (E / C / A)
          </label>
          <textarea
            rows={4}
            value={editGrading}
            onChange={(e) => setEditGrading(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white p-2.5 font-mono text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
          />
        </div>
      </div>

      {editError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
          {editError}
        </div>
      )}

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={savingEdit}
          className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Avbryt
        </button>
        <button
          type="submit"
          disabled={savingEdit}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" />
          <span>
            {savingEdit ? 'Sparar...' : 'Spara ändringar i Supabase'}
          </span>
        </button>
      </div>
    </form>
  );
}