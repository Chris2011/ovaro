import { describe, expect, it } from 'vitest';
import { registerTour, TourRunner, toursFor, type Tour } from '@/tours/tours';

const tour: Tour = {
  id: 'demo.intro',
  route: '/demo',
  steps: [
    { title: 'one', text: 'a' },
    { title: 'two', text: 'b' },
  ],
};

describe('tours', () => {
  it('walks forward and back, and marks the tour seen when it ends', () => {
    const seen: string[] = [];
    const runner = new TourRunner((id) => seen.push(id));
    runner.start(tour);
    expect(runner.active.value?.index).toBe(0);
    runner.back(); // nothing before the first step
    expect(runner.active.value?.index).toBe(0);
    runner.next();
    expect(runner.active.value?.index).toBe(1);
    runner.back();
    runner.next();
    runner.next(); // past the last step: done
    expect(runner.active.value).toBeNull();
    expect(seen).toEqual(['demo.intro']);
  });

  it('skipping also counts as seen; an empty tour does not start', () => {
    const seen: string[] = [];
    const runner = new TourRunner((id) => seen.push(id));
    runner.start({ id: 'empty', steps: [] });
    expect(runner.active.value).toBeNull();
    runner.start(tour);
    runner.close();
    expect(seen).toEqual(['demo.intro']);
  });

  it('finds the tours of a page; a registration can be withdrawn', () => {
    const registration = registerTour(tour);
    expect(toursFor('/demo').map((t) => t.id)).toEqual(['demo.intro']);
    registration.dispose();
    expect(toursFor('/demo')).toEqual([]);
  });
});
