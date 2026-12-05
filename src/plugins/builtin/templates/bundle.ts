import type { Bundle, BundleRule, Id, Rule, Workspace } from '@/plugin-api';

/**
 * Bundles as plain functions over the workspace (tested without the UI): a bundle keeps the fields, section names and
 * rules of a project; applying it to a project adds what is missing and replaces the rules it brought before. Rules
 * name sections by id, so a bundle stores them as `§section:<name>§` and puts in each project's own section ids.
 */

const TOKEN = /"§section:((?:[^"\\]|\\.)*)§"/g;

/** The rule with section ids of `projectId` replaced by name tokens. */
function tokenize(ws: Workspace, projectId: Id, rule: BundleRule): BundleRule {
  let json = JSON.stringify(rule);
  for (const sid of ws.projects[projectId]?.sectionIds ?? []) {
    const name = ws.sections[sid]?.name;
    if (name !== undefined) {
      json = json.split(JSON.stringify(sid)).join(JSON.stringify(`§section:${name}§`));
    }
  }
  return JSON.parse(json) as BundleRule;
}

/** The rule with name tokens replaced by the section ids of `projectId` (sections must exist). */
function untokenize(ws: Workspace, projectId: Id, rule: BundleRule): BundleRule {
  const byName = new Map((ws.projects[projectId]?.sectionIds ?? []).map((sid) => [ws.sections[sid]?.name ?? '', sid]));
  const json = JSON.stringify(rule).replace(TOKEN, (_m, name: string) => JSON.stringify(byName.get(JSON.parse(`"${name}"`)) ?? ''));
  return JSON.parse(json) as BundleRule;
}

/** What a project brings into a bundle now: its fields, section names and its own (or this bundle's) rules. */
export function capture(ws: Workspace, projectId: Id): Pick<Bundle, 'fieldIds' | 'sections' | 'rules'> {
  const project = ws.projects[projectId];
  if (!project) {
    return { fieldIds: [], sections: [], rules: [] };
  }
  const rules = Object.values(ws.rules)
    .filter((r) => r.projectId === projectId)
    .map(({ name, enabled, trigger, conditions, actions, elseActions }) =>
      tokenize(ws, projectId, { name, enabled, trigger, conditions, actions, ...(elseActions ? { elseActions } : {}) }),
    );
  return {
    fieldIds: [...project.customFieldIds],
    sections: project.sectionIds.map((sid) => ws.sections[sid]?.name ?? '').filter(Boolean),
    rules,
  };
}

/**
 * Applies a bundle to a project: missing fields and sections are added (nothing is removed), the rules this bundle
 * added before are replaced by its current ones, and the project joins the bundle. Returns how much was added.
 */
export function applyBundle(
  ws: Workspace,
  bundle: Bundle,
  projectId: Id,
  newId: () => Id,
): { fields: number; sections: number; rules: number } {
  const project = ws.projects[projectId];
  if (!project) {
    return { fields: 0, sections: 0, rules: 0 };
  }
  let fields = 0;
  for (const fid of bundle.fieldIds) {
    if (ws.customFields[fid] && !project.customFieldIds.includes(fid)) {
      project.customFieldIds.push(fid);
      fields++;
    }
  }
  const names = new Set(project.sectionIds.map((sid) => ws.sections[sid]?.name));
  let sections = 0;
  for (const name of bundle.sections) {
    if (!names.has(name)) {
      const section = { id: newId(), projectId, name, taskIds: [] };
      ws.sections[section.id] = section;
      project.sectionIds.push(section.id);
      names.add(name);
      sections++;
    }
  }
  for (const rule of Object.values(ws.rules)) {
    if (rule.projectId === projectId && rule.bundleId === bundle.id) {
      delete ws.rules[rule.id];
    }
  }
  for (const r of bundle.rules) {
    const rule: Rule = {
      ...untokenize(ws, projectId, r),
      id: newId(),
      projectId,
      bundleId: bundle.id,
      enabled: r.enabled ?? true,
      createdById: ws.meId,
      runs: 0,
      log: [],
    };
    ws.rules[rule.id] = rule;
  }
  if (!bundle.projectIds.includes(projectId)) {
    bundle.projectIds.push(projectId);
  }
  return { fields, sections, rules: bundle.rules.length };
}

/** Takes a project out of a bundle: what it brought stays, its rules become the project's own. */
export function detachBundle(ws: Workspace, bundle: Bundle, projectId: Id): void {
  bundle.projectIds = bundle.projectIds.filter((id) => id !== projectId);
  for (const rule of Object.values(ws.rules)) {
    if (rule.projectId === projectId && rule.bundleId === bundle.id) {
      delete rule.bundleId;
    }
  }
}
