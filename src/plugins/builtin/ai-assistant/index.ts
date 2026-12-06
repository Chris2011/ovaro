import { API_VERSION, persisted, type AppError, type Plugin, type PluginContext, type Result } from '@/plugin-api';
import de from './i18n/de.json';
import en from './i18n/en.json';
import { createConversation, type Actions } from './conversation';
import { createHistory } from './history';
import { chat, splitThinking } from './chat';
import { DEFAULT_CONFIG, cancelDownload, downloads, normalizeConfig } from './providers';

/** One-shot answers of the configured model for other plugins (`ctx.services.get('ai')`), e.g. summaries. */
export interface AiService {
  /** A model is set up. */
  ready(): boolean;
  /** One answer to a prompt, without tools and without the chat history; the text only (thoughts removed). */
  complete(prompt: string, options?: { system?: string; json?: boolean }): Promise<string>;
}

declare module '@/plugin-api' {
  interface ServiceMap {
    ai: AiService;
  }
}

/** What to undo when the plugin is switched off. */
const stops: (() => void)[] = [];

/** FNV-1a: a short fingerprint of a text (the project), so the chat need not keep a copy of it. */
function fingerprint(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  }
  return `${text.length}:${(hash >>> 0).toString(36)}`;
}

/**
 * What the assistant may do: Ovaro's commands. The commands of one answer run inside `ai-assistant.apply`, an
 * undoable command – nested undo steps merge, so they are one step ("Changes by the AI assistant").
 */
function actionsOf(ctx: PluginContext): Actions {
  type Call = { command: string; arguments: Record<string, unknown> };
  ctx.commands.register<Call[], Result<unknown>[]>({
    id: 'ai-assistant.apply',
    title: 'ai-assistant.undoLabel',
    palette: false,
    remote: false,
    undoable: true,
    run: async (calls) => {
      const results: Result<unknown>[] = [];
      for (const call of calls) {
        // a command without parameters gets none – models send {} for "no arguments"
        results.push(await ctx.commands.execute(call.command, Object.keys(call.arguments).length ? call.arguments : undefined));
      }
      return results;
    },
  });
  return {
    list: () => ctx.commands.list(),
    async run(calls) {
      const done = await ctx.commands.execute<Result<unknown>[]>('ai-assistant.apply', calls);
      return done.ok ? done.value : calls.map(() => done as { ok: false; error: AppError });
    },
    fingerprint: () => fingerprint(JSON.stringify(ctx.workspace.get())),
    undo: async () => void (await ctx.commands.execute('edit.undo')),
    help: (question, limit) => ctx.help.search(question, limit),
  };
}

/**
 * The AI assistant (MASTERPLAN 7.10): a local model of your own – Ollama, LM Studio, a LiteLLM proxy or any
 * OpenAI-compatible server – set up with a wizard (provider, connection test, model with one-click install through
 * Ollama) – and a chat with it: answers stream in (thoughts of thinking models folded), earlier chats are kept and
 * searchable. The model may use Ovaro's commands as tools; changes wait for the user's yes and are one undo step.
 * Everything stays on this computer.
 */
export const aiAssistantPlugin: Plugin = {
  manifest: {
    id: 'ai-assistant',
    name: 'ai-assistant.name',
    description: 'ai-assistant.description',
    version: '1.1.1',
    icon: 'ai',
    apiVersion: API_VERSION,
    builtin: true,
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    ctx.help.registerGuide({
      id: 'ai-assistant.setUp',
      title: 'ai-assistant.guides.setUp.title',
      steps: [
        {
          route: '/ai-assistant',
          target: '[data-tour="ai-set-up"]',
          title: 'ai-assistant.guides.setUp.start.title',
          text: 'ai-assistant.guides.setUp.start.text',
        },
        { title: 'ai-assistant.guides.setUp.wizard.title', text: 'ai-assistant.guides.setUp.wizard.text' },
      ],
    });
    for (const id of ['local', 'slow', 'actions']) {
      ctx.help.registerFaq({
        id: `ai-assistant.${id}`,
        question: `ai-assistant.faq.${id}.question`,
        answer: `ai-assistant.faq.${id}.answer`,
      });
    }
    for (const term of ['aiModel', 'quantization', 'gguf']) {
      ctx.glossary.registerTerm({ id: term, title: `ai-assistant.terms.${term}.title`, text: `ai-assistant.terms.${term}.text` });
    }
    const config = persisted(ctx.storage, 'config', DEFAULT_CONFIG, normalizeConfig);
    const history = createHistory(ctx.storage);
    const conversation = createConversation(config, history, () => ctx.i18n.locale(), actionsOf(ctx));
    ctx.services.provide('ai', {
      ready: () => config.value.configured,
      complete: async (prompt, options = {}) => {
        let text = '';
        const language = ctx.i18n.locale() === 'de' ? 'German' : 'English';
        const system = `${options.system ?? 'You are the assistant inside Ovaro, a work-management app.'} Answer in ${language}.${options.json ? ' Answer with JSON only, no prose, no code fence.' : ''}`;
        await chat(
          config.value,
          [
            { role: 'system', content: system },
            { role: 'user', content: prompt },
          ],
          (d) => (text += d.text ?? ''),
          new AbortController().signal,
          { temperature: 0.4 },
        );
        return splitThinking(text).text.trim();
      },
    });
    stops.push(conversation.stop, history.dispose);
    ctx.ui.registerRoute({
      path: '/ai-assistant',
      component: () => import('./AssistantView.vue'),
      props: { config, history, conversation },
    });
    ctx.ui.registerNavItem({ id: 'open', hub: 'work', label: 'ai-assistant.tile.title', icon: 'ai', to: '/ai-assistant', order: 60 });
    ctx.commands.register({
      id: 'ai-assistant.open',
      title: 'ai-assistant.open',
      category: 'app',
      keybinding: 'Tab+J',
      run: () => ctx.ui.navigate('/ai-assistant'),
    });
    // for others too (Ovi): ask in the chat; the answer streams in there, with its sources and any changes to confirm
    ctx.commands.register<{ question: string }, void>({
      id: 'ai-assistant.ask',
      title: 'ai-assistant.ask',
      palette: false,
      remote: false,
      description: 'Asks the AI assistant a question in its chat.',
      params: { type: 'object', properties: { question: { type: 'string' } }, required: ['question'] },
      when: () => config.value.configured && !conversation.busy.value,
      run: async (p) => {
        await ctx.ui.navigate('/ai-assistant');
        void conversation.send(p.question);
      },
    });
  },
  deactivate() {
    // switched off while working: stop the answer, the saving and the downloads
    stops.splice(0).forEach((stop) => stop());
    Object.keys(downloads).forEach(cancelDownload);
  },
};
