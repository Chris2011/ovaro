import { describe, expect, it } from 'vitest';
import { applyBundle, capture, detachBundle } from '@/plugins/builtin/templates/bundle';
import { createProjectEntity, createSection, createWorkspace } from '@/workspace/schema';
import type { Bundle, Rule } from '@/workspace/types';

let seq = 0;
const newId = () => `n${++seq}`;

function project(ws: ReturnType<typeof createWorkspace>, name: string, sections: string[]) {
  const p = createProjectEntity(name, ws.meId);
  ws.projects[p.id] = p;
  p.sectionIds = [];
  for (const s of sections.map((n) => createSection(p.id, n))) {
    ws.sections[s.id] = s;
    p.sectionIds.push(s.id);
  }
  return p;
}

describe('bundles', () => {
  it('captures fields, sections and rules (sections by name) and applies them to another project', () => {
    const ws = createWorkspace('Test');
    const source = project(ws, 'Source', ['To do', 'Done']);
    const target = project(ws, 'Target', ['Backlog']);
    ws.customFields.f1 = { id: 'f1', name: 'Phase', description: '', type: 'text', options: [], precision: 0, scope: 'workspace' } as never;
    source.customFieldIds = ['f1'];
    const done = source.sectionIds[1]!;
    ws.rules.r1 = {
      id: 'r1',
      projectId: source.id,
      name: 'Done → complete',
      enabled: true,
      trigger: { type: 'task-moved', sectionId: done },
      conditions: [],
      actions: [{ type: 'complete', value: true }],
      createdById: ws.meId,
      runs: 3,
    } as Rule;

    const bundle: Bundle = { id: 'b1', name: 'Team', ...capture(ws, source.id), projectIds: [source.id], createdAt: '' };
    expect(bundle.sections).toEqual(['To do', 'Done']);
    expect(JSON.stringify(bundle.rules)).toContain('§section:Done§');

    const added = applyBundle(ws, bundle, target.id, newId);
    expect(added).toEqual({ fields: 1, sections: 2, rules: 1 });
    expect(target.customFieldIds).toEqual(['f1']);
    const targetDone = target.sectionIds.find((sid) => ws.sections[sid]!.name === 'Done');
    const rule = Object.values(ws.rules).find((r) => r.projectId === target.id)!;
    expect(rule.trigger).toEqual({ type: 'task-moved', sectionId: targetDone });
    expect(rule.bundleId).toBe('b1');
    expect(bundle.projectIds).toEqual([source.id, target.id]);

    // applying again replaces the bundle's rules instead of adding them twice
    applyBundle(ws, bundle, target.id, newId);
    expect(Object.values(ws.rules).filter((r) => r.projectId === target.id)).toHaveLength(1);
    expect(target.sectionIds).toHaveLength(3);

    detachBundle(ws, bundle, target.id);
    expect(bundle.projectIds).toEqual([source.id]);
    expect(Object.values(ws.rules).find((r) => r.projectId === target.id)?.bundleId).toBeUndefined();
  });
});
