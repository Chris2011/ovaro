import { queries, type Task, type Workspace } from '@/plugin-api';

/**
 * Prompts of the AI helpers and the parsing of their answers – plain functions, so they are tested without a model.
 * The model gets the facts as short text, never the whole workspace.
 */

const line = (ws: Workspace, t: Task) =>
  `- ${t.completed ? '[x]' : '[ ]'} ${t.name}${t.assigneeId ? ` (${ws.users[t.assigneeId]?.name})` : ''}${t.dueOn ? ` due ${t.dueOn}` : ''}`;

export function taskFacts(ws: Workspace, task: Task): string {
  const comments = Object.values(ws.stories)
    .filter((s) => s.kind === 'comment' && s.target.type === 'task' && s.target.id === task.id)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((s) => `${ws.users[s.authorId]?.name ?? '?'}: ${s.text}`);
  const subtasks = task.subtaskIds.map((id) => ws.tasks[id]).filter((t): t is Task => !!t);
  return [
    `Task: ${task.name}`,
    task.assigneeId ? `Assignee: ${ws.users[task.assigneeId]?.name}` : 'Assignee: none',
    task.dueOn ? `Due: ${task.dueOn}` : '',
    `Projects: ${
      queries
        .taskProjects(ws, task)
        .map((p) => p.name)
        .join(', ') || 'none'
    }`,
    task.notes ? `Description:\n${task.notes}` : '',
    subtasks.length ? `Subtasks:\n${subtasks.map((t) => line(ws, t)).join('\n')}` : '',
    comments.length ? `Comments:\n${comments.join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function projectFacts(ws: Workspace, projectId: string, today: string): string {
  const project = ws.projects[projectId];
  if (!project) {
    return '';
  }
  const tasks = queries.projectTasks(ws, projectId);
  const done = tasks.filter((t) => t.completed);
  const overdue = tasks.filter((t) => queries.isOverdue(t, today));
  const milestones = tasks.filter((t) => t.type === 'milestone');
  return [
    `Project: ${project.name} (today ${today})`,
    project.description ? `About: ${project.description}` : '',
    `Progress: ${done.length} of ${tasks.length} tasks done, ${overdue.length} overdue.`,
    ...queries.sectionsOf(ws, project).map(
      (s) =>
        `Section ${s.name}:\n${queries
          .tasksOf(ws, s)
          .map((t) => line(ws, t))
          .join('\n')}`,
    ),
    milestones.length
      ? `Milestones: ${milestones.map((m) => `${m.name} ${m.dueOn ?? ''} ${m.completed ? 'done' : 'open'}`).join('; ')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export const PROMPTS = {
  summarize: (facts: string) =>
    `Summarise this task in 3 short bullet points: where it stands, what was decided, what is next.\n\n${facts}`,
  subtasks: (facts: string) => `Suggest 3 to 7 concrete subtasks for this task. One per line, no numbering, no extra text.\n\n${facts}`,
  improve: (facts: string) =>
    `Rewrite the task description so it is clear and actionable: goal, steps as a checklist, done when. Markdown, short.\n\n${facts}`,
  status: (facts: string) =>
    `Write a project status update in Markdown with the sections "## Summary", "## What we did", "## What's next", "## Risks". Start with one line "STATUS: on_track|at_risk|off_track".\n\n${facts}`,
  project: (brief: string) =>
    `Plan a project for this brief. Answer as JSON: {"name": string, "sections": [{"name": string, "tasks": [{"name": string, "days": number}]}]} with 2–5 sections and 3–8 tasks each; "days" = days from today until due.\n\nBrief: ${brief}`,
  teammate: (instructions: string, facts: string) =>
    `${instructions}\n\nYou were assigned this task. Do the work now and give the result in Markdown (no questions back).\n\n${facts}`,
};

/** Lines of a list answer → clean task names (bullets, numbers and checkboxes removed). */
export const parseLines = (text: string): string[] =>
  text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-*+•]|\d+[.)])\s*(?:\[[ x]\]\s*)?/i, '').trim())
    .filter((l) => l.length > 1 && l.length < 200)
    .slice(0, 12);

export interface ProjectPlan {
  name: string;
  sections: { name: string; tasks: { name: string; days?: number }[] }[];
}

/** The JSON of a project plan, also when the model wraps it in prose or a code fence. */
export function parsePlan(text: string): ProjectPlan | undefined {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) {
    return undefined;
  }
  try {
    const raw = JSON.parse(text.slice(start, end + 1)) as Partial<ProjectPlan>;
    if (typeof raw.name !== 'string' || !Array.isArray(raw.sections)) {
      return undefined;
    }
    return {
      name: raw.name,
      sections: raw.sections
        .filter((s) => s && typeof s.name === 'string')
        .map((s) => ({
          name: s.name,
          tasks: (Array.isArray(s.tasks) ? s.tasks : [])
            .filter((t) => t && typeof t.name === 'string')
            .map((t) => ({ name: t.name, days: Number(t.days) || undefined })),
        })),
    };
  } catch {
    return undefined;
  }
}

/** "STATUS: at_risk" in the first line of a status draft → the colour, and the rest as text. */
export function parseStatus(text: string): { status: 'on_track' | 'at_risk' | 'off_track'; text: string } {
  const m = /^\s*STATUS:\s*(on_track|at_risk|off_track)\s*$/im.exec(text);
  return { status: (m?.[1] as 'on_track' | 'at_risk' | 'off_track') ?? 'on_track', text: text.replace(/^\s*STATUS:.*$/im, '').trim() };
}
