import { createField, createProjectEntity, createSection, createTaskEntity, createUser, createWorkspace, newId } from '@/workspace/schema';
import type { Color, Id, Task, Workspace } from '@/workspace/types';

/** A day relative to today (YYYY-MM-DD), so the timeline and the calendar always show the work around today. */
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

/**
 * The sample workspace of the demo and the screenshots: a small product team with four projects, fields, tags, goals and a portfolio.
 * Made up – people, company and numbers.
 */
export function sampleWorkspace(): Workspace {
  const ws = createWorkspace('Lumen Studio', { name: 'Mia Kraus', email: 'mia@example.org' });
  const me = ws.meId;
  const people = [
    ['Sam Rivera', 'sam@example.org'],
    ['Lea Becker', 'lea@example.org'],
    ['Jonas Weber', 'jonas@example.org'],
    ['Priya Nair', 'priya@example.org'],
  ].map(([name, email], i) => {
    const u = createUser(name!, email!, i + 1);
    ws.users[u.id] = u;
    return u.id;
  });
  const [sam, lea, jonas, priya] = people as [Id, Id, Id, Id];
  const team = newId();
  ws.teams[team] = { id: team, name: 'Product', description: 'Website, app and launches.', memberIds: [me, ...people], color: 'purple' };

  const priority = createField('Priority', 'enum', {
    options: [
      { id: 'high', name: 'High', color: 'red', enabled: true },
      { id: 'medium', name: 'Medium', color: 'yellow', enabled: true },
      { id: 'low', name: 'Low', color: 'green', enabled: true },
    ],
  });
  const effort = createField('Effort', 'number', {});
  ws.customFields[priority.id] = priority;
  ws.customFields[effort.id] = effort;
  for (const [id, color] of [
    ['design', 'pink'],
    ['frontend', 'aqua'],
    ['content', 'orange'],
    ['bug', 'red'],
  ] as const) {
    ws.tags[id] = { id, name: id, color };
  }

  // My tasks: what is mine, by when it is due
  const mine = Object.values(ws.projects)
    .find((p) => p.kind === 'my-tasks')!
    .sectionIds.map((id) => ws.sections[id]!);
  const NOTES: Record<string, string> = {
    'Write the product texts':
      'Short and friendly, one idea per paragraph.\n\n- Start page\n- Features\n- Pricing\n\nAsk @[Priya Nair](user:PRIYA) for the pictures.',
  };
  type Row = [name: string, who: Id, start: number, due: number, prio: string, tags: string[], done?: boolean, milestone?: boolean];
  const project = (name: string, color: Color, sections: [string, Row[]][], description: string) => {
    const p = createProjectEntity(name, me, {
      color,
      teamId: team,
      memberIds: [me, ...people],
      description,
      customFieldIds: [priority.id, effort.id],
    });
    ws.projects[p.id] = p;
    for (const [sectionName, rows] of sections) {
      const s = createSection(p.id, sectionName);
      p.sectionIds.push(s.id);
      ws.sections[s.id] = s;
      for (const [taskName, who, start, due, prio, tags, done, milestone] of rows) {
        const t: Task = createTaskEntity(taskName, me, {
          memberships: [{ projectId: p.id, sectionId: s.id }],
          assigneeId: who,
          startOn: milestone ? undefined : day(start),
          dueOn: day(due),
          values: { [priority.id]: prio, [effort.id]: Math.max(1, due - start) },
          tagIds: tags,
          completed: !!done,
          type: milestone ? 'milestone' : 'task',
        });
        t.notes = (NOTES[taskName] ?? '').replace('PRIYA', priya);
        ws.tasks[t.id] = t;
        s.taskIds.push(t.id);
        if (who === me && !done) {
          mine[due <= 1 ? 1 : due <= 7 ? 2 : 3]!.taskIds.push(t.id);
        }
      }
    }
    return p;
  };

  const web = project(
    'Website relaunch',
    'blue',
    [
      [
        'Planning',
        [
          ['Collect feedback from support', lea, -14, -9, 'medium', ['content'], true],
          ['Define the new navigation', me, -10, 0, 'high', ['design']],
        ],
      ],
      [
        'In progress',
        [
          ['Design the start page', priya, -5, 3, 'high', ['design']],
          ['Build the page templates', jonas, -2, 8, 'high', ['frontend']],
          ['Write the product texts', lea, 0, 6, 'medium', ['content']],
          ['Fix the contact form on phones', sam, -1, 1, 'high', ['bug', 'frontend']],
        ],
      ],
      [
        'Review',
        [
          ['Accessibility check', me, 4, 10, 'medium', ['frontend']],
          ['Legal review of the imprint', sam, 6, 11, 'low', ['content']],
        ],
      ],
      ['Launch', [['Website goes live', me, 14, 14, 'high', [], false, true]]],
    ],
    'The new website: clearer navigation, faster pages and texts that speak to our customers.',
  );
  const app = project(
    'Mobile app 2.0',
    'purple',
    [
      [
        'Backlog',
        [
          ['Offline mode', jonas, 6, 20, 'medium', ['frontend']],
          ['Dark theme', priya, 10, 18, 'low', ['design']],
        ],
      ],
      [
        'Doing',
        [
          ['Sign in with a passkey', me, -3, 5, 'high', ['frontend']],
          ['New onboarding screens', priya, -6, 2, 'high', ['design']],
        ],
      ],
      ['Done', [['Crash on start (Android 15)', jonas, -12, -8, 'high', ['bug'], true]]],
    ],
    'Version 2.0 of the app: passkeys, a new onboarding and offline mode.',
  );
  const campaign = project(
    'Spring campaign',
    'orange',
    [
      [
        'Ideas',
        [
          ['Newsletter series', me, 2, 12, 'medium', ['content']],
          ['Social media plan', sam, 5, 15, 'low', ['content']],
        ],
      ],
      ['Production', [['Product video', priya, 1, 9, 'high', ['design']]]],
    ],
    'Tell everyone about the new website and the app in spring.',
  );
  const onboarding = project(
    'Customer onboarding',
    'green',
    [
      [
        'Steps',
        [
          ['Welcome e-mail', lea, -4, 2, 'medium', ['content']],
          ['Check-in call after a week', me, 1, 1, 'low', []],
        ],
      ],
    ],
    'A smoother first week for new customers.',
  );
  ws.favorites = [`project:${web.id}`, `project:${app.id}`];

  const goal = (name: string, current: number, target: number, projects: Id[], parentId?: Id, teamId?: Id) => {
    const id = newId();
    ws.goals[id] = {
      id,
      name,
      description: '',
      ownerId: me,
      teamId,
      timePeriod: 'H1 2027',
      parentId,
      supportingProjectIds: projects,
      supportingPortfolioIds: [],
      metric: { kind: 'percent', initial: 0, target, current, unit: '%', source: 'manual' },
      status: current / target > 0.5 ? 'on_track' : 'at_risk',
      memberIds: [me],
      createdAt: new Date().toISOString(),
    };
    return id;
  };
  const top = goal('Grow active customers by 30 %', 18, 30, []);
  goal('Launch the new website', 60, 100, [web.id, campaign.id], top);
  goal('Ship the app 2.0', 40, 100, [app.id], top);
  goal('Halve the time to the first project', 25, 50, [onboarding.id], top);

  const portfolio = newId();
  ws.portfolios[portfolio] = {
    id: portfolio,
    name: 'Product 2027',
    color: 'purple',
    ownerId: me,
    memberIds: [me],
    items: [web, app, campaign, onboarding].map((p) => `project:${p.id}`),
    customFieldIds: [],
    privacy: 'public',
    createdAt: new Date().toISOString(),
  };
  return ws;
}
