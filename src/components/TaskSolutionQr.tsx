import { QRCodeSVG } from 'qrcode.react';
import type { MathTask } from '../types';
import { formatTaskShortId } from './TaskCard';

interface Props {
  task: MathTask;
  isBuiltin?: boolean;
}

export function buildTaskSolutionUrl(task: MathTask, isBuiltin?: boolean): string {
  const url = new URL(window.location.origin + window.location.pathname);

  if (!isBuiltin && task.id) {
    url.searchParams.set('sol', formatTaskShortId(task));
    return url.toString();
  }

  // Reserv för lokalt genererade uppgifter som inte ligger i Supabase
  const payload = {
    c: task.course,
    t: task.topic,
    l: task.level,
    p: task.prompt,
    a: task.shortAnswer ?? '',
    s: task.solution ?? '',
  };
  const encoded = btoa(encodeURIComponent(JSON.stringify(payload)));
  url.searchParams.set('solData', encoded);
  return url.toString();
}

export default function TaskSolutionQr({ task, isBuiltin }: Props) {
  const solutionUrl = buildTaskSolutionUrl(task, isBuiltin);
  const shortId = formatTaskShortId(task);

  return (
    <div className="print-only flex shrink-0 flex-col items-center gap-0.5 rounded-lg border border-slate-300 bg-white p-1.5 text-center">
      <QRCodeSVG value={solutionUrl} size={56} level="M" />
      <span className="font-mono text-[8px] font-bold text-slate-700">
        #{shortId}
      </span>
      <span className="text-[7px] leading-none text-slate-500">
        Skanna för lösning
      </span>
    </div>
  );
}