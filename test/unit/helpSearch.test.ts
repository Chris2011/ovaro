import { describe, expect, it } from 'vitest';
import { searchHelp, type HelpDoc } from '@/help/helpSearch';

const DOCS: HelpDoc[] = [
  { kind: 'command', id: 'tuner.open', title: 'Open the tuner', text: '' },
  { kind: 'faq', id: 'tuner.mic', title: 'The tuner does not react – what can I do?', text: 'Allow the microphone …' },
  { kind: 'glossary', id: 'tuning', title: 'Tuning', text: 'Which note each string is tuned to.' },
  { kind: 'faq', id: 'faq.offline', title: 'Does Ovaro work without internet?', text: 'Yes. Open it once …' },
  { kind: 'tour', id: 'tuner.intro', title: 'Play a string', text: 'The needle shows how far off you are.' },
  { kind: 'faq', id: 'tuner.dropd', title: 'Wie stimme ich auf Drop D?', text: 'Wähle Instrument und Stimmung.' },
];
const ids = (question: string) => searchHelp(question, DOCS).map((doc) => doc.id);

describe('help search', () => {
  it('finds entries by the topic words of a question, other forms of a word included', () => {
    expect(ids('How do I tune my guitar?')).toEqual(['tuning', 'tuner.mic', 'tuner.open']);
    expect(ids('the microphone does not work')[0]).toBe('tuner.mic');
    expect(ids('works it offline without internet')).toEqual(['faq.offline']);
  });

  it('understands German questions and ignores words that say nothing', () => {
    expect(ids('Wie stimme ich meine Gitarre?')).toEqual(['tuner.dropd']);
    expect(ids('wie kann ich')).toEqual([]);
    expect(ids('   ')).toEqual([]);
  });

  it('puts title matches first and, on a tie, an answer before a command', () => {
    expect(ids('needle')).toEqual(['tuner.intro']);
    // the exact word beats another form of it ("Tuning"); on a tie the FAQ answer comes before the command
    expect(ids('tuner')).toEqual(['tuner.mic', 'tuner.open', 'tuning']);
  });

  it('keeps the list short', () => {
    expect(searchHelp('t', DOCS, 2).length).toBeLessThanOrEqual(2);
  });
});
