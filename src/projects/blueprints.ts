/**
 * Starting points of the new-project dialog (all texts are i18n keys below `blueprints.`). Saved templates of the
 * user come from the `templates` plugin; these are the built-in ones.
 */
export interface ProjectBlueprint {
  id: string;
  title: string;
  hint: string;
  sections: string[];
  view?: 'list' | 'board' | 'timeline' | 'calendar';
  /** [section index, task name key] */
  tasks?: [number, string][];
}

export const projectBlueprints: ProjectBlueprint[] = [
  { id: 'blank', title: 'blueprints.blank.title', hint: 'blueprints.blank.hint', sections: ['sections.untitled'] },
  {
    id: 'kanban',
    title: 'blueprints.kanban.title',
    hint: 'blueprints.kanban.hint',
    sections: ['blueprints.kanban.todo', 'blueprints.kanban.doing', 'blueprints.kanban.done'],
    view: 'board',
  },
  {
    id: 'launch',
    title: 'blueprints.launch.title',
    hint: 'blueprints.launch.hint',
    sections: ['blueprints.launch.plan', 'blueprints.launch.build', 'blueprints.launch.launch'],
    view: 'timeline',
    tasks: [
      [0, 'blueprints.launch.t1'],
      [0, 'blueprints.launch.t2'],
      [1, 'blueprints.launch.t3'],
      [2, 'blueprints.launch.t4'],
    ],
  },
  {
    id: 'requests',
    title: 'blueprints.requests.title',
    hint: 'blueprints.requests.hint',
    sections: ['blueprints.requests.new', 'blueprints.requests.progress', 'blueprints.requests.done'],
    view: 'board',
  },
  {
    id: 'meeting',
    title: 'blueprints.meeting.title',
    hint: 'blueprints.meeting.hint',
    sections: ['blueprints.meeting.agenda', 'blueprints.meeting.actions'],
    view: 'list',
  },
  {
    id: 'content',
    title: 'blueprints.content.title',
    hint: 'blueprints.content.hint',
    sections: ['blueprints.content.ideas', 'blueprints.content.writing', 'blueprints.content.review', 'blueprints.content.published'],
    view: 'calendar',
  },
];
