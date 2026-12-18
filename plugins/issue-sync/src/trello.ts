import { dates } from '@/plugin-api';
import { caller, MAX_PAGES } from './http';
import type { Connection, Fetch, Issue, IssueValues, Provider, RemoteComment, Repo } from './types';

interface Card {
  id: string;
  shortLink: string;
  shortUrl: string;
  name: string;
  desc: string;
  /** Archived. */
  closed: boolean;
  /** Marked as done (with or without a due date). */
  dueComplete: boolean;
  start: string | null;
  due: string | null;
  idList: string;
  labels: Label[];
  idMembers: string[];
  members?: { id: string; fullName: string }[];
  badges?: { comments?: number };
  dateLastActivity?: string;
  pos: number;
}
interface Label {
  id: string;
  name: string;
  color: string | null;
}
interface List {
  id: string;
  name: string;
  closed: boolean;
  pos: number;
}
interface Action {
  id: string;
  idMemberCreator: string;
  memberCreator?: { fullName?: string; username?: string };
  data: { text?: string };
  date: string;
}

const CARD = 'name,desc,closed,dueComplete,start,due,idList,labels,idMembers,badges,dateLastActivity,shortUrl,shortLink,pos';
const PAGE = 1000;

const day = (at: string | null) => (at ? dates.toIsoDate(new Date(at)) : '');
/** A day as the moment Trello keeps: the time the card had before, else noon. */
const moment = (iso: string | undefined, before?: string | null) => {
  if (!iso) {
    return null;
  }
  const at = dates.fromIsoDate(iso);
  const old = before ? new Date(before) : undefined;
  at.setHours(old?.getHours() ?? 12, old?.getMinutes() ?? 0);
  return at.toISOString();
};
const labelName = (l: Label) => l.name || l.color || 'label';
const sameSet = (a: string[] = [], b: string[] = []) => a.length === b.length && a.every((x) => b.includes(x));

/**
 * Trello: a board is a project, its lists are the sections (the `milestone` of a card), a card is a task. Done is the
 * card's check mark or the archive. The first member is the assignee; the others stay on the card.
 */
export function trello(c: Connection, fetcher: Fetch): Provider {
  const call = caller('https://api.trello.com/1', `OAuth oauth_consumer_key="${c.user}", oauth_token="${c.token}"`, fetcher);
  // a provider lives for one sync: lists and labels are read once
  const cache = new Map<string, Promise<unknown>>();
  const once = <T>(path: string): Promise<T> => {
    if (!cache.has(path)) {
      cache.set(
        path,
        call<T>(path).then((r) => r.data),
      );
    }
    return cache.get(path) as Promise<T>;
  };
  /** Open lists in the board's order, then the archived ones (their cards still need a name for their section). */
  const listsOf = async (repo: Repo) =>
    [...(await once<List[]>(`/boards/${repo.id}/lists/all?fields=name,closed,pos`))].sort(
      (a, b) => Number(a.closed) - Number(b.closed) || a.pos - b.pos,
    );
  const cards = new Map<string, Card>();
  const issue = (card: Card, lists: List[]): Issue => {
    cards.set(card.shortLink, card);
    const assignee = card.idMembers[0] ?? '';
    return {
      key: card.shortLink,
      title: card.name,
      body: card.desc,
      closed: card.dueComplete || card.closed,
      labels: [...new Set(card.labels.map(labelName))],
      assignee,
      assigneeName: card.members?.find((m) => m.id === assignee)?.fullName,
      milestone: lists.find((l) => l.id === card.idList)?.name ?? '',
      start: day(card.start),
      due: day(card.due),
      url: card.shortUrl,
      updatedAt: card.dateLastActivity,
      commentCount: card.badges?.comments,
    };
  };
  /** Ids of labels by name; a new one is added to the board. */
  const labelIds = async (repo: Repo, names: string[] = []) => {
    const known = await once<Label[]>(`/boards/${repo.id}/labels?fields=name,color&limit=1000`);
    const ids: string[] = [];
    for (const name of names) {
      let label = known.find((l) => labelName(l).toLowerCase() === name.toLowerCase());
      if (!label) {
        label = (await call<Label>('/labels', { body: { name, color: null, idBoard: repo.id } })).data;
        known.push(label);
      }
      ids.push(label.id);
    }
    return ids;
  };
  const comment = (a: Action): RemoteComment => ({
    id: a.id,
    author: a.idMemberCreator,
    authorName: a.memberCreator?.fullName || a.memberCreator?.username || '',
    body: a.data.text ?? '',
    createdAt: a.date,
  });
  return {
    repos: async () =>
      (await call<{ id: string; name: string; shortUrl: string }[]>('/members/me/boards?filter=open&fields=name,shortUrl')).data.map(
        (b) => ({
          id: b.id,
          name: b.name,
          url: b.shortUrl,
        }),
      ),
    // archived cards too: one that is archived later must not look deleted
    issues: async (repo) => {
      const all: Card[] = [];
      let before = '';
      for (let page = 0; page < MAX_PAGES; page++) {
        const { data } = await call<Card[]>(
          `/boards/${repo.id}/cards/all?fields=${CARD}&members=true&member_fields=fullName&limit=${PAGE}${before && `&before=${before}`}`,
        );
        all.push(...data);
        if (data.length < PAGE) {
          break;
        }
        // ids grow with time, so the smallest is the oldest
        before = data.reduce((min, x) => (x.id < min ? x.id : min), data[0]!.id);
      }
      const lists = await listsOf(repo);
      const order = new Map(lists.map((l, i) => [l.id, i]));
      return all.sort((a, b) => (order.get(a.idList) ?? 0) - (order.get(b.idList) ?? 0) || a.pos - b.pos).map((x) => issue(x, lists));
    },
    activity: async () => [],
    milestones: async (repo) => (await listsOf(repo)).map((l) => l.name),
    sections: async (repo) => [...new Set((await listsOf(repo)).filter((l) => !l.closed).map((l) => l.name))],
    create: async (repo, v) => {
      const lists = await listsOf(repo);
      const { data } = await call<Card>('/cards', {
        body: {
          // a card is always in a list: without one of its name, in the first
          idList: (lists.find((l) => l.name === v.milestone) ?? lists[0])?.id,
          name: v.title,
          desc: v.body,
          start: moment(v.start),
          due: moment(v.due),
          dueComplete: v.closed,
          idLabels: await labelIds(repo, v.labels),
          idMembers: v.assignee ? [v.assignee] : [],
          pos: 'bottom',
        },
      });
      return issue(data, lists);
    },
    update: async (repo, i, v: IssueValues) => {
      const lists = await listsOf(repo);
      const list = v.milestone !== i.milestone ? lists.find((l) => l.name === v.milestone) : undefined;
      const card = cards.get(i.key);
      const { data } = await call<Card>(`/cards/${i.key}`, {
        method: 'PUT',
        body: {
          name: v.title,
          desc: v.body,
          ...(v.closed === i.closed ? {} : v.closed ? { dueComplete: true } : { dueComplete: false, closed: false }),
          ...((v.start ?? '') === (i.start ?? '') ? {} : { start: moment(v.start, card?.start) }),
          ...((v.due ?? '') === (i.due ?? '') ? {} : { due: moment(v.due, card?.due) }),
          ...(list ? { idList: list.id } : {}),
          ...(sameSet(v.labels, i.labels) ? {} : { idLabels: await labelIds(repo, v.labels) }),
        },
      });
      // one by one, so the other members of the card stay
      // shortcut: with several members the next one may come back as assignee, sync all members once tasks have more than one
      if (v.assignee !== i.assignee) {
        if (i.assignee) {
          await call(`/cards/${i.key}/idMembers/${i.assignee}`, { method: 'DELETE' });
        }
        if (v.assignee && !data.idMembers.includes(v.assignee)) {
          await call(`/cards/${i.key}/idMembers`, { body: { value: v.assignee } });
        }
      }
      return issue(data, lists);
    },
    comments: async (_repo, i) =>
      (await call<Action[]>(`/cards/${i.key}/actions?filter=commentCard&limit=1000`)).data.map(comment).reverse(),
    comment: async (_repo, i, body) => comment((await call<Action>(`/cards/${i.key}/actions/comments`, { body: { text: body } })).data),
  };
}
