import type { CommandRegistry } from '@/commands/registry';
import { glossary } from '@/glossary/glossary';
import { tr } from '@/shared/i18n/i18n';
import { tours } from '@/tours/tours';
import { faq } from './faq';
import type { HelpDoc } from './helpSearch';

/**
 * Everything the help can answer with – FAQ, glossary, guides and tours, commands – in the current language. Read it at
 * each question: commands and plugins come and go.
 */
export const helpDocs = (commands: CommandRegistry): HelpDoc[] => [
  ...[...faq.values()].map((e) => ({ kind: 'faq' as const, id: e.id, title: tr(e.question), text: tr(e.answer) })),
  ...[...glossary.values()].map((e) => ({ kind: 'glossary' as const, id: e.id, title: tr(e.title), text: tr(e.text) })),
  ...tours
    .filter((tour) => tour.steps.length)
    .map((tour) => ({
      kind: tour.title ? ('guide' as const) : ('tour' as const),
      id: tour.id,
      title: tr(tour.title ?? tour.steps[0]!.title),
      text: tour.steps.map((s) => tr(s.text)).join(' '),
    })),
  ...commands
    .list()
    .filter((c) => c.palette !== false && commands.isEnabled(c.id))
    .map((c) => ({ kind: 'command' as const, id: c.id, title: tr(c.title), text: c.description ?? '' })),
];
