import type { PluginContext, Ref, Workspace } from '@/plugin-api';

const RECORDS = {
  task: 'tasks',
  project: 'projects',
  portfolio: 'portfolios',
  goal: 'goals',
  message: 'messages',
  page: 'pages',
  team: 'teams',
} as const;

/** The name (or title) of what a notification is about; undefined when it was deleted. */
export function targetName(ws: Workspace, ref: Ref): string | undefined {
  const item = ws[RECORDS[ref.type]][ref.id] as { name?: string; title?: string } | undefined;
  return item ? (item.name ?? item.title ?? '') : undefined;
}

/** The page that shows a target, for those that have one (tasks open in the pane instead). */
function pathOf(ws: Workspace, ref: Ref): string | undefined {
  if (ref.type === 'project') {
    return `/projects/${ref.id}`;
  }
  const message = ref.type === 'message' ? ws.messages[ref.id] : undefined;
  return message?.target.type === 'project' ? `/projects/${message.target.id}/messages` : undefined;
}

export const canOpen = (ws: Workspace, ref: Ref): boolean =>
  targetName(ws, ref) !== undefined && (ref.type === 'task' || !!pathOf(ws, ref));

export async function openTarget(ctx: PluginContext, ws: Workspace, ref: Ref): Promise<void> {
  if (ref.type === 'task') {
    await ctx.ui.openTask(ref.id);
    return;
  }
  const path = pathOf(ws, ref);
  if (path) {
    await ctx.ui.navigate(path);
  }
}
