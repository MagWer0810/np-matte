import katex from 'katex';
import type { MathTask } from '../types';
import { normalizeMathInput, sanitizeTexCommand } from '../components/MathText';
import { TASK_TEMPLATES } from './generator';

export interface ValidationIssue {
  taskId: string;
  field: string;
  formula: string;
  error: string;
}

function validateStringFormulas(
  taskId: string,
  field: string,
  text: string
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const normalized = normalizeMathInput(text);
  const tokenRe = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(normalized)) !== null) {
    const isDisplay = match[1] !== undefined;
    const rawTex = (isDisplay ? match[1] : match[2]).trim();
    const tex = sanitizeTexCommand(rawTex);
    try {
      katex.renderToString(tex, {
        displayMode: isDisplay,
        throwOnError: true,
        strict: false,
      });
    } catch (err) {
      issues.push({
        taskId,
        field,
        formula: rawTex,
        error: err instanceof Error ? err.message : 'Ogiltig LaTeX-syntax',
      });
    }
  }

  return issues;
}

export function validateTaskFormulas(task: MathTask): ValidationIssue[] {
  return [
    ...validateStringFormulas(task.id, 'Uppgiftstext', task.prompt),
    ...validateStringFormulas(task.id, 'Kortfacit', task.shortAnswer),
    ...validateStringFormulas(task.id, 'Lösningsförslag', task.solution),
    ...validateStringFormulas(task.id, 'Bedömningsanvisning', task.grading),
  ];
}

export function runFullFormulaValidation(extraTasks: MathTask[] = []): {
  totalTested: number;
  issues: ValidationIssue[];
} {
  const issues: ValidationIssue[] = [];
  let totalTested = 0;

  for (let run = 0; run < 5; run++) {
    for (const tpl of TASK_TEMPLATES) {
      const task = tpl.generate();
      totalTested++;
      issues.push(...validateTaskFormulas(task));
    }
  }

  for (const task of extraTasks) {
    totalTested++;
    issues.push(...validateTaskFormulas(task));
  }

  return { totalTested, issues };
}
