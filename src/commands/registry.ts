import { AppError, fail, ok, toAppError, type Result } from '@/shared/errors';
import { Emitter, toDisposable, type Disposable } from '@/shared/events';

/** A JSON Schema, as far as commands describe their parameters with it. */
export interface JsonSchema {
  type?: 'object' | 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'null';
  description?: string;
  enum?: readonly (string | number)[];
  minimum?: number;
  maximum?: number;
  items?: JsonSchema;
  properties?: Record<string, JsonSchema>;
  required?: readonly string[];
  additionalProperties?: boolean;
}

/**
 * Everything a user can do is a command with an id and JSON-like parameters (as in SoundCraft):
 * menus, buttons, shortcuts, the palette and later the remote API all go through here.
 */
export interface CommandSpec<P = void, R = unknown> {
  /** Namespaced id, e.g. `edit.undo` or `tuner.open`. */
  id: string;
  /** i18n key (or plain text) shown in the palette and the undo history. */
  title: string;
  category?: string;
  /** e.g. `Mod+Shift+P`; `Mod` is Cmd on macOS and Ctrl elsewhere. */
  keybinding?: string | string[];
  /** Listed in the command palette (default true). */
  palette?: boolean;
  /**
   * Changes the workspace: runs inside an undo transaction. `silent` for changes the system makes on its own
   * (notifications, defaults, migrations): saved like the others, but no undo step.
   */
  undoable?: boolean | 'silent';
  /** Command is only available while this returns true. */
  when?: () => boolean;
  /** What it does, in a sentence – for the remote API's documentation (English, like the code). */
  description?: string;
  /** Its parameters as a JSON Schema (an object) – documents the remote API and its MCP tools. */
  params?: JsonSchema;
  /** Offered to programs over the remote API (default true); false for commands that need what JSON cannot carry (a File). */
  remote?: boolean;
  /** Only reads, changes nothing: programs and the AI assistant may run it without asking (default false). */
  readOnly?: boolean;
  run: (params: P) => R | Promise<R>;
}

// Stored type-erased; `execute` restores the types at the call site.
type AnySpec = CommandSpec<never, unknown>;

export interface ExecutedEvent {
  id: string;
  params: unknown;
  result: Result<unknown>;
}

export type Transact = <R>(label: string, fn: () => R | Promise<R>, silent?: boolean) => Promise<R>;

export class CommandRegistry {
  readonly onDidChange = new Emitter<void>();
  readonly onDidExecute = new Emitter<ExecutedEvent>();
  private commands = new Map<string, AnySpec>();

  constructor(private readonly transact: Transact = async (_label, fn) => fn()) {}

  register<P, R>(spec: CommandSpec<P, R>): Disposable {
    if (!/^[a-z0-9][\w-]*(\.[\w-]+)+$/i.test(spec.id)) {
      throw new AppError('command.invalidId', `Invalid command id "${spec.id}"`, { id: spec.id });
    }
    if (this.commands.has(spec.id)) {
      throw new AppError('command.duplicate', `Command "${spec.id}" is already registered`, { id: spec.id });
    }
    this.commands.set(spec.id, spec as unknown as AnySpec);
    this.onDidChange.emit();
    return toDisposable(() => {
      if (this.commands.get(spec.id) === (spec as unknown as AnySpec)) {
        this.commands.delete(spec.id);
        this.onDidChange.emit();
      }
    });
  }

  has(id: string): boolean {
    return this.commands.has(id);
  }

  get(id: string): Readonly<AnySpec> | undefined {
    return this.commands.get(id);
  }

  list(): Readonly<AnySpec>[] {
    return [...this.commands.values()];
  }

  isEnabled(id: string): boolean {
    const spec = this.commands.get(id);
    if (!spec) {
      return false;
    }
    try {
      return spec.when ? spec.when() : true;
    } catch {
      return false;
    }
  }

  /** Never throws: failures come back as `{ ok: false, error }`. */
  async execute<R = unknown>(id: string, params?: unknown): Promise<Result<R>> {
    const spec = this.commands.get(id);
    let result: Result<R>;
    if (!spec) {
      result = fail(new AppError('command.unknown', `Unknown command "${id}"`, { id }));
    } else if (!this.isEnabled(id)) {
      result = fail(new AppError('command.disabled', `Command "${id}" is not available right now`, { id }));
    } else {
      try {
        const run = () => spec.run(params as never);
        const value = spec.undoable ? await this.transact(spec.title, run, spec.undoable === 'silent') : await run();
        result = ok(value as R);
      } catch (error) {
        result = fail(toAppError(error, 'command.failed'));
      }
    }
    this.onDidExecute.emit({ id, params, result });
    return result;
  }
}
