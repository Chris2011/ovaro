import { LIST, type BridgeResponse, type CommandInfo } from '../protocol';

/** What the bridge answers for a command: the tab's response, or why there is none. */
export type Ask = (command: string, params?: unknown) => Promise<BridgeResponse | 'no-tab' | 'timeout'>;

interface JsonRpcMessage {
  jsonrpc?: string;
  id?: string | number | null;
  method?: unknown;
  params?: { protocolVersion?: string; name?: string; arguments?: Record<string, unknown> };
}

const SERVER_INFO = { name: 'ovaro', title: 'Ovaro', version: '1.0.0' };
/** Newest first; a client asking for another version gets the newest. */
const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const INSTRUCTIONS =
  'Controls Ovaro, a work-management app open in the browser (tasks, projects, My tasks, goals, portfolios, rules). ' +
  'Every tool is one of its commands, with undo. Read the workspace with workspace_get, a project with project_get and a task with task_get; ' +
  'create and change tasks with task_create and task_update.';
const NO_TAB = 'No Ovaro tab is open – open the app in a browser (npm run dev).';
const TIMEOUT = 'The Ovaro tab did not answer in time.';

/** Clients accept only [A-Za-z0-9_-] in tool names: "metronome-ui.setTempo" → "metronome-ui_setTempo". */
export const toolName = (command: string) => command.replaceAll('.', '_');
const text = (value: unknown) => ({ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value) });

/**
 * The MCP server of the remote API (Model Context Protocol, JSON-RPC 2.0): one tool per command programs may call,
 * run in the open tab like a REST request. The bridge serves it as Streamable HTTP at `/mcp` (plain JSON answers, no
 * event stream, no sessions); `mcpStdio.mjs` passes stdio clients through to it.
 */
export function createMcp(ask: Ask) {
  /** The commands of the open tab that programs may call; null without a tab. */
  async function commands(): Promise<CommandInfo[] | null> {
    const listed = await ask(LIST);
    return typeof listed === 'object' && listed.ok ? (listed.value as CommandInfo[]).filter((c) => c.remote) : null;
  }

  async function callTool(name: string, args: Record<string, unknown>) {
    const offered = await commands();
    const command = offered?.find((c) => toolName(c.id) === name);
    if (!command) {
      return { content: [text(offered ? `Unknown tool: ${name}` : NO_TAB)], isError: true };
    }
    // a command without parameters gets none – clients send {} for "no arguments"
    const answer = await ask(command.id, command.params ? args : undefined);
    if (answer === 'no-tab' || answer === 'timeout') {
      return { content: [text(answer === 'no-tab' ? NO_TAB : TIMEOUT)], isError: true };
    }
    if (!answer.ok) {
      return { content: [text(`${answer.error.code}: ${answer.error.message}`)], isError: true };
    }
    const file = answer.value as { name?: string; type?: string; base64?: string } | undefined;
    if (file?.base64 && file.type?.startsWith('image/')) {
      return { content: [{ type: 'image', data: file.base64, mimeType: file.type }] };
    }
    if (file?.base64) {
      // a file is no text for a model: name, type, size, and where programs download it
      return {
        content: [
          text({
            name: file.name,
            type: file.type,
            bytes: Math.floor((file.base64.length * 3) / 4),
            download: 'GET /api/library/<id>/file',
          }),
        ],
      };
    }
    return { content: [text(answer.value ?? { ok: true })] };
  }

  /** Answers one JSON-RPC message; null for notifications and responses (nothing to answer). */
  async function handle(received: unknown): Promise<object | null> {
    const message = received as JsonRpcMessage;
    const reply = (result: unknown) => ({ jsonrpc: '2.0', id: message.id, result });
    const fail = (code: number, error: string) => ({ jsonrpc: '2.0', id: message?.id ?? null, error: { code, message: error } });
    if (message?.jsonrpc !== '2.0') {
      return fail(-32600, 'Invalid request');
    }
    if (typeof message.method !== 'string' || message.id === undefined) {
      return null;
    }
    switch (message.method) {
      case 'initialize': {
        const wanted = message.params?.protocolVersion ?? '';
        return reply({
          protocolVersion: PROTOCOL_VERSIONS.includes(wanted) ? wanted : PROTOCOL_VERSIONS[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: SERVER_INFO,
          instructions: INSTRUCTIONS,
        });
      }
      case 'ping':
        return reply({});
      case 'tools/list':
        return reply({
          tools: ((await commands()) ?? []).map((c) => ({
            name: toolName(c.id),
            title: c.description ?? c.id,
            description: c.description ?? c.id,
            inputSchema: c.params ?? { type: 'object', properties: {} },
            annotations: { readOnlyHint: c.readOnly, openWorldHint: false },
          })),
        });
      case 'tools/call':
        return reply(await callTool(String(message.params?.name ?? ''), message.params?.arguments ?? {}));
      case 'resources/list':
        return reply({ resources: [] });
      case 'prompts/list':
        return reply({ prompts: [] });
      default:
        return fail(-32601, `Method not found: ${message.method}`);
    }
  }

  return { handle };
}
