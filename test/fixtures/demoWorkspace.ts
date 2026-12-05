import { addDays, today } from '@/shared/dates';
import {
  addMyTasks,
  createField,
  createProjectEntity,
  createSection,
  createTaskEntity,
  createUser,
  createWorkspace,
  newId,
} from '@/workspace/schema';
import type { Color, Id, Project, Task, Workspace } from '@/workspace/types';

/**

 * Test fixture – a demo workspace (never shipped in the app): a small company with people, two teams, four projects, fields, goals, a portfolio and a page –
 * dates relative to today, so it always looks alive. Texts are English (it is data, not UI).
 */
export function createDemoWorkspace(name = 'Ovaro Demo', now = today()): Workspace {
  const ws = createWorkspace(name, { name: 'Chris Lenz', email: 'chris@example.com' });
  const me = ws.meId;
  ws.users[me]!.title = 'Product Lead';
  const people = [
    ['Mara Schulz', 'mara@example.com', 'Designer'],
    ['Jonas Weber', 'jonas@example.com', 'Frontend Developer'],
    ['Lea Fischer', 'lea@example.com', 'Marketing Manager'],
    ['Tom Becker', 'tom@example.com', 'Backend Developer'],
    ['Aylin Kaya', 'aylin@example.com', 'Content Writer'],
  ].map(([n, e, title], i) => {
    const u = createUser(n!, e!, i + 1);
    u.title = title;
    ws.users[u.id] = u;
    addMyTasks(ws, u.id);
    return u.id;
  });
  const [mara, jonas, lea, tom, aylin] = people as [Id, Id, Id, Id, Id];
  ws.users[tom]!.vacation = { from: addDays(now, 10), to: addDays(now, 17) };

  const product = {
    id: newId(),
    name: 'Product',
    description: 'Builds and ships the app.',
    memberIds: [me, mara, jonas, tom],
    color: 'blue' as Color,
  };
  const marketing = {
    id: newId(),
    name: 'Marketing',
    description: 'Tells the world.',
    memberIds: [me, lea, aylin],
    color: 'hot-pink' as Color,
  };
  ws.teams[product.id] = product;
  ws.teams[marketing.id] = marketing;

  // fields
  const priority = createField('Priority', 'enum', {
    options: [
      { id: newId(), name: 'High', color: 'red', enabled: true },
      { id: newId(), name: 'Medium', color: 'yellow-orange', enabled: true },
      { id: newId(), name: 'Low', color: 'blue-green', enabled: true },
    ],
  });
  const status = createField('Status', 'enum', {
    options: [
      { id: newId(), name: 'On track', color: 'green', enabled: true },
      { id: newId(), name: 'At risk', color: 'yellow', enabled: true },
      { id: newId(), name: 'Off track', color: 'red', enabled: true },
    ],
  });
  const effort = createField('Effort (points)', 'number', { description: 'Story points' });
  const budget = createField('Budget', 'currency', { precision: 0, currency: '€' });
  const channel = createField('Channel', 'multi_enum', {
    options: ['Blog', 'Newsletter', 'Social', 'Video'].map((n, i) => ({
      id: newId(),
      name: n,
      color: (['purple', 'aqua', 'pink', 'orange'] as Color[])[i]!,
      enabled: true,
    })),
  });
  for (const f of [priority, status, effort, budget, channel]) {
    ws.customFields[f.id] = f;
  }
  const [high, medium, low] = priority.options.map((o) => o.id) as [Id, Id, Id];

  const tags = ['bug', 'design', 'quick win', 'customer'].map((n, i) => {
    const id = newId();
    ws.tags[id] = { id, name: n, color: (['red', 'purple', 'green', 'blue'] as Color[])[i]! };
    return id;
  });

  const project = (n: string, teamId: Id, color: Color, icon: string, sections: string[], fields: Id[], extra: Partial<Project> = {}) => {
    const p = createProjectEntity(n, me, { teamId, color, icon, customFieldIds: fields, memberIds: ws.teams[teamId]!.memberIds, ...extra });
    ws.projects[p.id] = p;
    const sectionIds = sections.map((s) => {
      const sec = createSection(p.id, s);
      ws.sections[sec.id] = sec;
      p.sectionIds.push(sec.id);
      return sec.id;
    });
    return { p, sectionIds };
  };

  type Spec = {
    name: string;
    who?: Id;
    start?: number;
    due?: number;
    done?: boolean;
    pri?: Id;
    pts?: number;
    notes?: string;
    subs?: string[];
    tags?: number[];
    type?: Task['type'];
  };
  const add = (projectId: Id, sectionId: Id, s: Spec): Task => {
    const t = createTaskEntity(s.name, me, {
      notes: s.notes ?? '',
      assigneeId: s.who,
      startOn: s.start != null ? addDays(now, s.start) : undefined,
      dueOn: s.due != null ? addDays(now, s.due) : undefined,
      completed: !!s.done,
      completedAt: s.done ? new Date(Date.now() - 86_400_000 * 2).toISOString() : undefined,
      type: s.type ?? 'task',
      approvalStatus: s.type === 'approval' ? 'pending' : undefined,
      memberships: [{ projectId, sectionId }],
      tagIds: (s.tags ?? []).map((i) => tags[i]!),
      followerIds: [...new Set([me, ...(s.who ? [s.who] : [])])],
    });
    if (s.pri) {
      t.values[priority.id] = s.pri;
    }
    if (s.pts != null) {
      t.values[effort.id] = s.pts;
    }
    ws.tasks[t.id] = t;
    ws.sections[sectionId]!.taskIds.push(t.id);
    for (const sub of s.subs ?? []) {
      const c = createTaskEntity(sub, me, { parentId: t.id, assigneeId: s.who });
      ws.tasks[c.id] = c;
      t.subtaskIds.push(c.id);
    }
    if (s.who) {
      const mine = Object.values(ws.projects).find((p) => p.kind === 'my-tasks' && p.ownerId === s.who)!;
      const due = t.dueOn;
      const slot = !due ? 3 : due <= now ? 1 : due <= addDays(now, 7) ? 2 : 3;
      ws.sections[mine.sectionIds[s.done ? 0 : slot]!]!.taskIds.push(t.id);
    }
    return t;
  };

  // 1 Website relaunch
  const web = project(
    'Website Relaunch',
    product.id,
    'blue',
    'globe',
    ['Backlog', 'To do', 'In progress', 'Review', 'Done'],
    [priority.id, effort.id, status.id],
    {
      description: 'New website with the new brand, faster pages and a self-service help center.',
      startOn: addDays(now, -20),
      dueOn: addDays(now, 40),
      brief:
        '## Why\nThe old site is slow and does not explain the product.\n\n## Goals\n- Load in under 1 s\n- Sign-ups +30 %\n- Help center answers the top 20 questions',
      resources: [{ title: 'Brand guide', url: 'https://example.com/brand' }],
    },
  );
  ws.sections[web.sectionIds[4]!]!.marksComplete = true;
  const [wb, wt, wp, wr, wd] = web.sectionIds as [Id, Id, Id, Id, Id];
  const kickoff = add(web.p.id, wd, { name: 'Kick-off meeting', who: me, due: -18, done: true, type: 'milestone' });
  const sitemap = add(web.p.id, wd, { name: 'Define sitemap', who: mara, start: -17, due: -12, done: true, pri: medium, pts: 3 });
  const wire = add(web.p.id, wr, {
    name: 'Wireframes for all pages',
    who: mara,
    start: -11,
    due: -1,
    pri: high,
    pts: 8,
    tags: [1],
    subs: ['Home', 'Pricing', 'Help center', 'Sign-up'],
  });
  const design = add(web.p.id, wp, {
    name: 'Visual design',
    who: mara,
    start: 0,
    due: 9,
    pri: high,
    pts: 8,
    tags: [1],
    notes: 'Use the new **brand colours**. Dark mode included.',
  });
  const fe = add(web.p.id, wp, { name: 'Build page templates', who: jonas, start: 2, due: 18, pri: high, pts: 13 });
  const cms = add(web.p.id, wt, { name: 'Set up CMS and content model', who: tom, start: 1, due: 8, pri: medium, pts: 5 });
  const copy = add(web.p.id, wt, { name: 'Write page copy', who: aylin, start: 3, due: 14, pri: medium, pts: 5 });
  add(web.p.id, wt, { name: 'Fix slow image loading on mobile', who: jonas, due: 2, pri: high, pts: 2, tags: [0, 2] });
  const seo = add(web.p.id, wb, { name: 'SEO redirects from old URLs', who: tom, start: 19, due: 24, pri: low, pts: 3 });
  const qa = add(web.p.id, wb, { name: 'QA and accessibility check', who: jonas, start: 25, due: 32, pri: medium, pts: 5 });
  const signoff = add(web.p.id, wb, { name: 'Design sign-off', who: me, due: 10, type: 'approval' });
  const launch = add(web.p.id, wb, { name: 'Launch', who: me, due: 40, type: 'milestone' });
  sitemap.dependencyIds.push(kickoff.id);
  wire.dependencyIds.push(sitemap.id);
  design.dependencyIds.push(wire.id);
  signoff.dependencyIds.push(design.id);
  fe.dependencyIds.push(design.id, cms.id);
  copy.dependencyIds.push(wire.id);
  qa.dependencyIds.push(fe.id, copy.id);
  seo.dependencyIds.push(fe.id);
  launch.dependencyIds.push(qa.id, seo.id);

  // 2 Product launch
  const launchP = project(
    'Product Launch Q1',
    marketing.id,
    'hot-pink',
    'rocket',
    ['Planning', 'Content', 'Campaign', 'Launch day'],
    [priority.id, budget.id, channel.id],
    {
      description: 'Everything for the launch of version 2.',
      startOn: addDays(now, -5),
      dueOn: addDays(now, 60),
    },
  );
  const [lp, lc, lca, ld] = launchP.sectionIds as [Id, Id, Id, Id];
  add(launchP.p.id, lp, { name: 'Define target audience and message', who: lea, due: -2, done: true, pri: high });
  add(launchP.p.id, lp, { name: 'Launch budget', who: me, due: 3, pri: high, type: 'approval' });
  add(launchP.p.id, lc, { name: 'Blog post: what is new in v2', who: aylin, due: 12, pri: medium, tags: [3] });
  add(launchP.p.id, lc, { name: 'Product video', who: mara, start: 5, due: 25, pri: high, subs: ['Script', 'Recording', 'Editing'] });
  add(launchP.p.id, lc, { name: 'Update screenshots', who: mara, due: 20, pri: low, tags: [2] });
  add(launchP.p.id, lca, { name: 'Newsletter to all customers', who: lea, due: 45, pri: medium });
  add(launchP.p.id, lca, { name: 'Social media plan', who: lea, start: 10, due: 30, pri: medium });
  add(launchP.p.id, ld, { name: 'Go live', who: me, due: 60, type: 'milestone' });

  // 3 IT requests (intake)
  const it = project('IT Requests', product.id, 'cool-gray', 'inbox', ['New', 'In progress', 'Waiting', 'Solved'], [priority.id], {
    description: 'Requests from the whole company, via the form.',
  });
  ws.sections[it.sectionIds[3]!]!.marksComplete = true;
  add(it.p.id, it.sectionIds[0]!, { name: 'New laptop for Aylin', who: tom, due: 5, pri: medium, tags: [3] });
  add(it.p.id, it.sectionIds[1]!, { name: 'VPN does not connect from home', who: tom, due: 0, pri: high, tags: [0] });
  add(it.p.id, it.sectionIds[3]!, { name: 'Printer on 2nd floor', who: tom, due: -4, done: true, pri: low });

  // 4 personal
  const personal = project('Team offsite', marketing.id, 'green', 'star', ['Ideas', 'Booked'], [], { privacy: 'team' });
  add(personal.p.id, personal.sectionIds[0]!, { name: 'Find a location', who: lea, due: 21 });
  add(personal.p.id, personal.sectionIds[0]!, { name: 'Agenda draft', who: me, due: 15 });

  // a private task of mine in My tasks only
  const mine = Object.values(ws.projects).find((p) => p.kind === 'my-tasks' && p.ownerId === me)!;
  const privateTask = createTaskEntity('Prepare 1:1 with Mara', me, { assigneeId: me, dueOn: addDays(now, 1) });
  ws.tasks[privateTask.id] = privateTask;
  ws.sections[mine.sectionIds[1]!]!.taskIds.push(privateTask.id);

  // comments
  const comment = (taskId: Id, authorId: Id, text: string, hoursAgo: number) => {
    const id = newId();
    ws.stories[id] = {
      id,
      target: { type: 'task', id: taskId },
      kind: 'comment',
      authorId,
      text,
      createdAt: new Date(Date.now() - hoursAgo * 3_600_000).toISOString(),
      likes: [],
    };
  };
  comment(wire.id, mara, 'First draft is in Figma, feedback welcome!', 30);
  comment(wire.id, me, `Looks great @[Mara Schulz](user:${mara}) – can we make the pricing table simpler?`, 20);
  comment(design.id, jonas, 'I need the final colour tokens before I start the templates.', 4);

  // status, goals, portfolio, page, notification
  const statusId = newId();
  ws.statusUpdates[statusId] = {
    id: statusId,
    target: { type: 'project', id: web.p.id },
    status: 'at_risk',
    title: 'Design is one week late',
    text: '## Summary\nWireframes took longer than planned.\n\n## What we did\n- Sitemap done\n- Wireframes in review\n\n## Next\n- Visual design\n- CMS setup',
    authorId: me,
    createdAt: new Date(Date.now() - 86_400_000).toISOString(),
  };
  web.p.statusId = statusId;

  const year = String(new Date().getFullYear());
  const g1 = newId();
  const g2 = newId();
  const g3 = newId();
  ws.goals[g1] = {
    id: g1,
    name: 'Grow active customers to 5 000',
    description: '',
    ownerId: me,
    timePeriod: year,
    supportingProjectIds: [],
    supportingPortfolioIds: [],
    metric: { kind: 'number', initial: 3200, target: 5000, current: 3900, source: 'manual' },
    status: 'on_track',
    memberIds: [me, lea],
    createdAt: new Date().toISOString(),
  };
  ws.goals[g2] = {
    id: g2,
    name: 'Launch the new website',
    description: '',
    ownerId: me,
    teamId: product.id,
    timePeriod: year,
    parentId: g1,
    supportingProjectIds: [web.p.id],
    supportingPortfolioIds: [],
    metric: { kind: 'percent', initial: 0, target: 100, current: 0, source: 'projects' },
    status: 'at_risk',
    memberIds: [me],
    createdAt: new Date().toISOString(),
  };
  ws.goals[g3] = {
    id: g3,
    name: 'Successful v2 launch',
    description: '',
    ownerId: lea,
    teamId: marketing.id,
    timePeriod: year,
    parentId: g1,
    supportingProjectIds: [launchP.p.id],
    supportingPortfolioIds: [],
    metric: { kind: 'percent', initial: 0, target: 100, current: 0, source: 'projects' },
    status: 'on_track',
    memberIds: [lea, aylin],
    createdAt: new Date().toISOString(),
  };

  const pf = newId();
  ws.portfolios[pf] = {
    id: pf,
    name: 'Company initiatives',
    color: 'purple',
    ownerId: me,
    memberIds: [me, lea],
    items: [`project:${web.p.id}`, `project:${launchP.p.id}`, `project:${it.p.id}`],
    customFieldIds: [priority.id],
    privacy: 'public',
    createdAt: new Date().toISOString(),
  };

  const page = newId();
  ws.pages[page] = {
    id: page,
    title: 'How we work',
    icon: 'book',
    content:
      '# How we work\n\n- Every piece of work is a task with **one** owner.\n- Due dates are promises – move them early.\n- Status updates every Friday.\n',
    authorId: me,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  ws.favorites = [`project:${web.p.id}`, `project:${launchP.p.id}`, `portfolio:${pf}`];
  const note = newId();
  ws.notifications[note] = {
    id: note,
    userId: me,
    kind: 'comment',
    target: { type: 'task', id: design.id },
    actorId: jonas,
    text: 'I need the final colour tokens before I start the templates.',
    createdAt: new Date(Date.now() - 4 * 3_600_000).toISOString(),
    read: false,
    archived: false,
  };
  const note2 = newId();
  ws.notifications[note2] = {
    id: note2,
    userId: me,
    kind: 'mention',
    target: { type: 'task', id: wire.id },
    actorId: mara,
    createdAt: new Date(Date.now() - 30 * 3_600_000).toISOString(),
    read: true,
    archived: false,
  };
  return ws;
}
