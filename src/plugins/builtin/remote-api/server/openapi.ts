import type { CommandInfo } from '../protocol';

/** Readable resources: a GET path and the command that answers it. */
export const RESOURCES: Record<string, { command: string; summary: string }> = {
  '/workspace': { command: 'workspace.get', summary: 'The open workspace: people, teams, projects, fields, tags, goals, portfolios.' },
  '/projects': { command: 'project.list', summary: 'All projects with their sections.' },
  '/brief': { command: 'guide.brief', summary: "The user's day: overdue, due today, due soon, waiting, approvals." },
};

const ERROR = { $ref: '#/components/schemas/Error' };
const answers = (value: Record<string, unknown> = {}) => ({
  '200': { description: 'Done', content: { 'application/json': { schema: { type: 'object', properties: { value } } } } },
  '400': { description: 'The app refused it (wrong parameters, not possible now)', content: { 'application/json': { schema: ERROR } } },
  '403': { description: 'Not from this computer, or from another web page', content: { 'application/json': { schema: ERROR } } },
  '503': { description: 'No Ovaro tab is open', content: { 'application/json': { schema: ERROR } } },
});
/** "task.create" → "task": the plugin (or part of the app) a command belongs to. */
const tagOf = (id: string) => id.split('.')[0]!;

/**
 * The OpenAPI 3.1 description of the remote API, built from the commands of the open app – one path per command that
 * programs may call, with its description and its parameters' JSON Schema – plus the fixed endpoints. Swagger UI
 * (`/api/docs`) shows it; without an open tab only the fixed endpoints are listed.
 */
export function openApi(commands: readonly CommandInfo[], server: string, version: string) {
  const remote = commands.filter((c) => c.remote);
  const paths: Record<string, unknown> = {
    '/health': {
      get: {
        tags: ['api'],
        summary: 'Is the bridge up, and is a Ovaro tab connected?',
        responses: {
          '200': {
            description: 'Up',
            content: {
              'application/json': { schema: { type: 'object', properties: { ok: { type: 'boolean' }, tab: { type: 'boolean' } } } },
            },
          },
        },
      },
    },
    '/commands': {
      get: {
        tags: ['api'],
        summary: 'The commands of the open app, with their parameters',
        responses: answers({ type: 'array', items: { type: 'object' } }),
      },
    },
  };
  for (const [path, { summary }] of Object.entries(RESOURCES)) {
    paths[path] = { get: { tags: ['resources'], summary, responses: answers() } };
  }
  for (const command of remote) {
    paths[`/commands/${command.id}`] = {
      post: {
        tags: [tagOf(command.id)],
        operationId: command.id,
        summary: command.description ?? command.id,
        description: command.enabled ? undefined : 'Not available right now in the app.',
        ...(command.params ? { requestBody: { required: true, content: { 'application/json': { schema: command.params } } } } : {}),
        responses: answers(),
      },
    };
  }
  return {
    openapi: '3.1.0',
    info: {
      title: 'Ovaro remote API',
      version,
      description:
        'Runs the commands of the open Ovaro tab – the same ones as its buttons, the command list and the shortcuts, with undo. Only from this computer; from elsewhere with a token (OVARO_REMOTE_TOKEN).',
    },
    servers: [{ url: `${server}/api` }],
    paths,
    components: {
      schemas: {
        Error: {
          type: 'object',
          properties: {
            error: {
              type: 'object',
              properties: { code: { type: 'string' }, message: { type: 'string' }, params: { type: 'object' } },
              required: ['code', 'message'],
            },
          },
        },
      },
    },
  };
}
