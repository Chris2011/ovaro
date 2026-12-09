/**
 * Patches for the undo history: what a step changed, as the values before and after at each changed path. Plain
 * objects are compared key by key; arrays and everything else count as one value. A missing key is `undefined`
 * (JSON documents have no other use for it).
 */
export interface Patch {
  path: string[];
  before: unknown;
  after: unknown;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Deep equality of plain JSON values (missing and undefined count as the same). */
function equal(a: unknown, b: unknown): boolean {
  if (a === b) {
    return true;
  }
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) {
    return false;
  }
  if (Array.isArray(a)) {
    const other = b as unknown[];
    return a.length === other.length && a.every((v, i) => equal(v, other[i]));
  }
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>];
  for (const key in x) {
    if (!equal(x[key], y[key])) {
      return false;
    }
  }
  for (const key in y) {
    if (!(key in x) && y[key] !== undefined) {
      return false;
    }
  }
  return true;
}

/** The changes from `a` to `b` (both plain JSON values). Paths are built only for what changed. */
export function diff(a: unknown, b: unknown): Patch[] {
  const out: Patch[] = [];
  const path: string[] = [];
  const walk = (x: unknown, y: unknown) => {
    if (isObject(x) && isObject(y)) {
      for (const key in x) {
        path.push(key);
        walk(x[key], y[key]);
        path.pop();
      }
      for (const key in y) {
        if (!(key in x) && y[key] !== undefined) {
          out.push({ path: [...path, key], before: undefined, after: y[key] });
        }
      }
    } else if (!equal(x, y)) {
      out.push({ path: [...path], before: x, after: y });
    }
  };
  walk(a, b);
  return out;
}

/**
 * Writes one side of the patches into `target` (in place: through a reactive proxy, so views update just where
 * something changed). `copy` keeps the history's own values untouched.
 */
export function applyPatches(target: object, patches: readonly Patch[], side: 'before' | 'after', copy: <V>(value: V) => V): void {
  const list = side === 'before' ? [...patches].reverse() : patches;
  for (const patch of list) {
    const value = patch[side];
    let node = target as Record<string, unknown>;
    for (const key of patch.path.slice(0, -1)) {
      if (!isObject(node[key])) {
        node[key] = {};
      }
      node = node[key] as Record<string, unknown>;
    }
    const last = patch.path.at(-1);
    if (last === undefined) {
      continue;
    }
    if (value === undefined) {
      delete node[last];
    } else {
      node[last] = copy(value);
    }
  }
}

/**
 * Brings back what the patches removed – records, and entries of lists – on top of whatever changed since: unlike
 * writing the values before, later changes to the same lists stay. What is there already, or has lost its place, is left.
 */
export function restoreRemoved(target: object, patches: readonly Patch[]): void {
  const copy = <V>(value: V): V => JSON.parse(JSON.stringify(value)) as V;
  for (const { path, before, after } of patches) {
    const parent = path.slice(0, -1).reduce<unknown>((node, key) => (isObject(node) ? node[key] : undefined), target);
    const key = path.at(-1);
    if (!isObject(parent) || key === undefined || before === undefined) {
      continue;
    }
    const now = parent[key];
    if (after === undefined) {
      if (now === undefined) {
        parent[key] = copy(before);
      }
    } else if (Array.isArray(before) && Array.isArray(after) && Array.isArray(now)) {
      for (const [i, value] of before.entries()) {
        if (!after.includes(value) && !now.includes(value)) {
          // behind the nearest entry that was in front of it
          const inFront = before.slice(0, i).filter((v) => now.includes(v));
          now.splice(inFront.length ? now.indexOf(inFront.at(-1)) + 1 : 0, 0, value);
        }
      }
    }
  }
}
