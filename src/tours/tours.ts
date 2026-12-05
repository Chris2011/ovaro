import { shallowReactive, shallowRef } from 'vue';
import { contribute } from '@/shared/contributions';
import type { Disposable } from '@/shared/events';

/** One coach mark: what it points at and what it says. */
export interface TourStep {
  /** CSS selector of the element to point at, e.g. `[data-tour="tuner-start"]`; none = centred card. */
  target?: string;
  /** i18n keys (or plain text). */
  title: string;
  text: string;
  /** The page this step is on; a guide goes there first (exact path). */
  route?: string;
}

/**
 * A short guided tour, provided as data by the core or a plugin. A tour with a `title` is a guide (a how-to): it
 * never starts by itself, the help lists it, and its steps may lead across pages.
 */
export interface Tour {
  /** Unique, below the owner's id: `tuner.intro`. */
  id: string;
  /** Starts by itself the first time this page opens (exact path). */
  route?: string;
  /** The name of a guide, an i18n key: "Add a song and play it". */
  title?: string;
  steps: TourStep[];
}

export const tours = shallowReactive<Tour[]>([]);

export const registerTour = (tour: Tour): Disposable => contribute(tours, tour);

export const toursFor = (path: string): Tour[] => tours.filter((t) => t.route === path);

export const findTour = (id: string): Tour | undefined => tours.find((t) => t.id === id);

/** The guides (tours with a title), for the help. */
export const guides = (): Tour[] => tours.filter((t) => t.title);

/** How long to wait for a page's elements before a step shows anyway (lazy pages render a moment later). */
const WAIT_MS = 3000;

/** Resolves once `selector` matches, or after WAIT_MS. */
export function whenPresent(selector: string | undefined): Promise<void> {
  const started = performance.now();
  return new Promise((resolve) => {
    const check = () => {
      if (!selector || document.querySelector(selector) || performance.now() - started > WAIT_MS) {
        resolve();
      } else {
        requestAnimationFrame(check);
      }
    };
    check();
  });
}

export interface ActiveTour {
  tour: Tour;
  index: number;
}

/**
 * Runs one tour at a time: next, back, close. Closing or finishing marks the tour as seen, so it does not
 * start by itself again. Pure state – the overlay shows it, `markSeen` stores it.
 */
export class TourRunner {
  readonly active = shallowRef<ActiveTour | null>(null);

  constructor(private readonly markSeen: (id: string) => void) {}

  start(tour: Tour): void {
    if (tour.steps.length) {
      this.active.value = { tour, index: 0 };
    }
  }

  next(): void {
    const current = this.active.value;
    if (!current) {
      return;
    }
    if (current.index + 1 < current.tour.steps.length) {
      this.active.value = { ...current, index: current.index + 1 };
    } else {
      this.close();
    }
  }

  back(): void {
    const current = this.active.value;
    if (current && current.index > 0) {
      this.active.value = { ...current, index: current.index - 1 };
    }
  }

  /** Done or skipped: either way the tour counts as seen. */
  close(): void {
    const current = this.active.value;
    if (current) {
      this.markSeen(current.tour.id);
      this.active.value = null;
    }
  }
}
