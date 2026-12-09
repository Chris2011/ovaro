import { Emitter } from '@/shared/events';
import { applyPatches, diff, type Patch } from './patches';

interface Entry {
  label: string;
  /** What the step changed (patches.ts): undo writes the values before, redo the values after. */
  patches: Patch[];
}

/**
 * Undo history of patches: a transaction clones the state before, compares it with the state after, and keeps only
 * what changed (paths with their values before and after). Undo writes the old values back at those paths only – so a change the
 * system made elsewhere in the meantime stays. Transactions that change nothing leave no entry, nested transactions
 * merge into the outer one, a failing one rolls back. A `silent` transaction is a change the system makes on its own
 * (a notification, a default dashboard, a migration): it is saved but leaves no undo step, so Undo always undoes what
 * the user did.
 */
export class History<T extends object> {
  readonly changed = new Emitter<void>();
  /** Every change made here (own steps, undo, redo, silent ones) as patches – what a sync sends. Not remote ones. */
  readonly committed = new Emitter<Patch[]>();
  /** Remote patches that came while a command ran: applied when it is done. */
  private pending: Patch[][] = [];
  private undoStack: Entry[] = [];
  private redoStack: Entry[] = [];
  private depth = 0;

  constructor(
    private readonly read: () => T,
    private readonly write: (state: T) => void,
    private readonly limit = 200,
    private readonly clone: (state: T) => T = (s) => structuredClone(s),
    /** Where undo and redo write the old or new values (the reactive state, so views update in place). */
    private readonly target: () => object = read,
  ) {}

  async transact<R>(label: string, fn: () => R | Promise<R>, silent = false): Promise<R> {
    if (this.depth > 0) {
      return fn();
    }
    const before = this.clone(this.read());
    this.depth++;
    let result: R;
    try {
      result = await fn();
    } catch (error) {
      this.write(before);
      throw error;
    } finally {
      this.depth--;
    }
    // compared with the live state (no second clone); only the changed values are copied
    const patches = diff(before, this.read()).map((p) => ({ ...p, after: p.after === undefined ? undefined : this.copy(p.after) }));
    if (patches.length) {
      this.committed.emit(patches);
    }
    this.flushRemote();
    if (patches.length) {
      if (silent) {
        this.changed.emit();
        return result;
      }
      this.undoStack.push({ label, patches });
      if (this.undoStack.length > this.limit) {
        this.undoStack.shift();
      }
      this.redoStack = [];
      this.changed.emit();
    }
    return result;
  }

  /** Returns the label of the undone step, or undefined when there was nothing to undo. */
  undo(): string | undefined {
    const entry = this.undoStack.pop();
    if (!entry) {
      return undefined;
    }
    applyPatches(this.target(), entry.patches, 'before', this.copy);
    this.redoStack.push(entry);
    this.committed.emit(entry.patches.map((p) => ({ path: p.path, before: p.after, after: p.before })).reverse());
    this.changed.emit();
    return entry.label;
  }

  redo(): string | undefined {
    const entry = this.redoStack.pop();
    if (!entry) {
      return undefined;
    }
    applyPatches(this.target(), entry.patches, 'after', this.copy);
    this.undoStack.push(entry);
    this.committed.emit(entry.patches);
    this.changed.emit();
    return entry.label;
  }

  /**
   * Changes from another device: written in like a redo, without an undo step and without being reported as own
   * changes. While a command runs they wait, so they never become part of the user's step.
   */
  applyRemote(patches: Patch[]): void {
    this.pending.push(patches);
    if (this.depth === 0) {
      this.flushRemote();
    }
  }

  private flushRemote(): void {
    const waiting = this.pending;
    this.pending = [];
    for (const patches of waiting) {
      applyPatches(this.target(), patches, 'after', this.copy);
    }
    if (waiting.length) {
      this.changed.emit();
    }
  }

  /** A fresh copy of a value from an entry, so the entry itself is never changed. */
  private readonly copy = <V>(value: V): V => this.clone(value as unknown as T) as unknown as V;

  /** The latest step Undo would take back, e.g. to `forget` it later. */
  get lastStep(): object | undefined {
    return this.undoStack.at(-1);
  }

  /** Makes a step final: Undo no longer reaches it – nor what came before it, which may build on what it removed. */
  forget(step: object): void {
    const i = this.undoStack.indexOf(step as Entry);
    if (i >= 0) {
      this.undoStack.splice(0, i + 1);
      this.changed.emit();
    }
  }

  clear(): void {
    this.undoStack = [];
    this.redoStack = [];
    this.changed.emit();
  }

  /** True while a transaction runs – changes made now become part of an undo step. */
  get inTransaction(): boolean {
    return this.depth > 0;
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  get undoLabel(): string | undefined {
    return this.undoStack.at(-1)?.label;
  }

  get redoLabel(): string | undefined {
    return this.redoStack.at(-1)?.label;
  }
}
