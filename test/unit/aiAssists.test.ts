import { describe, expect, it } from 'vitest';
import { parseLines, parsePlan, parseStatus, projectFacts, taskFacts } from '@/plugins/builtin/ai-assists/prompts';
import { createDemoWorkspace } from '../fixtures/demoWorkspace';

describe('AI helpers', () => {
  it('turns list answers into task names', () => {
    expect(parseLines('1. Book venue\n- [ ] Send invites\n* Order food\n\nok')).toEqual(['Book venue', 'Send invites', 'Order food', 'ok']);
  });

  it('reads a plan also inside prose and fences', () => {
    const plan = parsePlan('Sure!\n```json\n{"name":"Offsite","sections":[{"name":"Plan","tasks":[{"name":"Venue","days":3}]}]}\n```');
    expect(plan?.sections[0]?.tasks[0]).toEqual({ name: 'Venue', days: 3 });
    expect(parsePlan('no json')).toBeUndefined();
  });

  it('reads the status colour of a draft', () => {
    expect(parseStatus('STATUS: at_risk\n## Summary\nLate.')).toEqual({ status: 'at_risk', text: '## Summary\nLate.' });
  });

  it('gives the model short facts', () => {
    const ws = createDemoWorkspace('Demo', '2026-12-01');
    const task = Object.values(ws.tasks).find((t) => t.name === 'Wireframes for all pages')!;
    expect(taskFacts(ws, task)).toContain('Comments:');
    const project = Object.values(ws.projects).find((p) => p.name === 'Website Relaunch')!;
    expect(projectFacts(ws, project.id, '2026-12-01')).toContain('Section Backlog');
  });
});
