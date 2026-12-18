/** The services Ovaro talks to. GitHub, GitLab and Bitbucket hold code; Jira, Redmine and Trello only tickets. */
export const PROVIDERS = ['github', 'gitlab', 'bitbucket', 'jira', 'redmine', 'trello'] as const;
export type ProviderId = (typeof PROVIDERS)[number];
/** No pull requests to list, and no webhook a person could add in its settings: no Repository tab, no instant updates. */
export const TICKETS_ONLY: readonly string[] = ['redmine', 'trello'] satisfies ProviderId[];
/** They do not answer web pages (no CORS): their calls go through the Ovaro server. */
export const RELAYED: readonly string[] = ['jira', 'redmine'] satisfies ProviderId[];

/** How to reach one account. The token stays on this device (plugin storage), never in the workspace. */
export interface Connection {
  id: string;
  provider: ProviderId;
  /** Web address of the site: https://gitlab.com, https://acme.atlassian.net, a self-hosted server … */
  url: string;
  /** Bitbucket user name, Jira e-mail or Trello API key (they log in with user + token); empty for a token alone. */
  user: string;
  token: string;
  /** Calls go through the Ovaro server (`/api/relay`) – Jira Cloud and Redmine refuse calls from web pages. */
  relay?: boolean;
}

/** A repository (GitHub, GitLab, Bitbucket), a Jira or Redmine project or a Trello board: what becomes one Ovaro project. */
export interface Repo {
  /** Stable id for the API: `owner/name`, a GitLab or Redmine project id, a Jira project key, a Trello board id. */
  id: string;
  name: string;
  url: string;
}

/**
 * The values of an issue (ticket) that sync with a task. An issue leaves out what its service does not have (labels,
 * dates): that field then never syncs, and the task keeps its own.
 */
export interface IssueValues {
  title: string;
  body: string;
  closed: boolean;
  labels?: string[];
  /** The service's id of the person it is assigned to (GitHub login, GitLab user id, Jira account id …); '' for nobody. */
  assignee: string;
  /** Title of its milestone (Jira: fix version, Redmine: version, Trello: list); '' for none. In Ovaro: the section of that name. */
  milestone: string;
  /** Start and due day (`YYYY-MM-DD`); '' for none. */
  start?: string;
  due?: string;
}

export interface Issue extends IssueValues {
  /** Number or key the API addresses it by (`12`, `ABC-12`). */
  key: string;
  url: string;
  /** How the assignee is called, for a new profile here. */
  assigneeName?: string;
  /** Last change (a new comment counts): comments are fetched only when it moved. */
  updatedAt?: string;
  /** Number of comments, when the service says it: none, nothing to fetch. */
  commentCount?: number;
}

/** A comment on an issue. */
export interface RemoteComment {
  id: string;
  /** The service's id of the author, and their name. */
  author: string;
  authorName: string;
  body: string;
  createdAt: string;
}

/** Pull requests, merge requests and discussions: shown with a link, they stay where they are. */
export interface Activity {
  kind: 'pull' | 'discussion';
  title: string;
  url: string;
  author: string;
  updatedAt: string;
}

export interface Provider {
  repos(): Promise<Repo[]>;
  issues(repo: Repo): Promise<Issue[]>;
  activity(repo: Repo): Promise<Activity[]>;
  /** Titles of the repository's milestones (Jira: versions); a task goes into one only by a section of that name. */
  milestones(repo: Repo): Promise<string[]>;
  /** The sections a new project starts with (Trello: the board's lists); without, one for tickets with no milestone. */
  sections?(repo: Repo): Promise<string[]>;
  create(repo: Repo, values: IssueValues): Promise<Issue>;
  update(repo: Repo, issue: Issue, values: IssueValues): Promise<Issue>;
  comments(repo: Repo, issue: Issue): Promise<RemoteComment[]>;
  comment(repo: Repo, issue: Issue, body: string): Promise<RemoteComment>;
}

/** The fetch the providers use (a test passes its own). */
export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
