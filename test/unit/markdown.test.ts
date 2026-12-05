import { describe, expect, it } from 'vitest';
import { markdownToText, renderMarkdown } from '@/shared/ui/markdown';

describe('renderMarkdown', () => {
  it('escapes HTML and refuses script links', () => {
    const html = renderMarkdown('<img src=x onerror=alert(1)> [x](javascript:alert(1)) "quote"');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img');
    expect(html).not.toContain('href="javascript');
  });

  it('formats the usual Markdown', () => {
    const html = renderMarkdown('## Plan\n- **bold** and *it* and `a*b*`\n- [x] done\n\n1. one');
    expect(html).toContain('<h2>Plan</h2>');
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('<code>a*b*</code>');
    expect(html).toContain('☑ done');
    expect(html).toContain('<ol><li>one</li></ol>');
  });

  it('renders mentions and task links', () => {
    const html = renderMarkdown('Hi @[Mara Schulz](user:u1), see [Spec](task:t1) and https://example.com');
    expect(html).toContain('<span class="ov-mention">@Mara Schulz</span>');
    expect(html).toContain('href="?task=t1"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(markdownToText('Hi @[Mara](user:u1) **now**')).toBe('Hi @Mara now');
  });
});
