import { describe, expect, it, vi } from 'vitest';
import { CommandRegistry } from '@/commands/registry';
import { PluginHost, type Plugin, type PluginManifest } from '@/plugin-host/host';

interface Ctx {
  commands: { register: CommandRegistry['register'] };
}

function setup(opts: { disabled?: string[] } = {}) {
  const commands = new CommandRegistry();
  const onError = vi.fn();
  const host = new PluginHost<Ctx>({
    apiVersion: 1,
    createContext: (_m, track) => ({ commands: { register: (spec) => track(commands.register(spec)) } }),
    isDisabled: (id) => opts.disabled?.includes(id) ?? false,
    onError,
  });
  return { commands, host, onError };
}

const manifest = (id: string, extra: Partial<PluginManifest> = {}): PluginManifest => ({
  id,
  name: id,
  version: '1.0.0',
  apiVersion: 1,
  ...extra,
});

const plugin = (id: string, extra: Partial<PluginManifest> = {}, activate?: Plugin<Ctx>['activate']): Plugin<Ctx> => ({
  manifest: manifest(id, extra),
  activate:
    activate ??
    ((ctx) => {
      ctx.commands.register({ id: `${id}.run`, title: id, run: () => id });
    }),
});

describe('PluginHost', () => {
  it('activates plugins and their registrations', async () => {
    const s = setup();
    s.host.register(plugin('a'));
    await s.host.activateAll();
    expect(s.host.get('a')?.state).toBe('active');
    expect(s.commands.has('a.run')).toBe(true);
  });

  it('isolates a failing plugin and disposes what it registered', async () => {
    const s = setup();
    s.host.register(
      plugin('bad', {}, (ctx) => {
        ctx.commands.register({ id: 'bad.half', title: '', run: () => 0 });
        throw new Error('kaputt');
      }),
    );
    s.host.register(plugin('good'));
    await s.host.activateAll();
    expect(s.host.get('bad')?.state).toBe('error');
    expect(s.host.get('bad')?.error?.message).toBe('kaputt');
    expect(s.commands.has('bad.half')).toBe(false);
    expect(s.host.get('good')?.state).toBe('active');
    expect(s.onError).toHaveBeenCalledOnce();
  });

  it('activates dependencies first and fails on missing ones', async () => {
    const s = setup();
    const order: string[] = [];
    s.host.register(plugin('child', { dependsOn: ['parent'] }, () => void order.push('child')));
    s.host.register(plugin('parent', {}, () => void order.push('parent')));
    s.host.register(plugin('orphan', { dependsOn: ['ghost'] }));
    await s.host.activateAll();
    expect(order).toEqual(['parent', 'child']);
    expect(s.host.get('orphan')?.error?.code).toBe('plugin.dependency');
  });

  it('detects dependency cycles', async () => {
    const s = setup();
    s.host.register(plugin('x', { dependsOn: ['y'] }));
    s.host.register(plugin('y', { dependsOn: ['x'] }));
    await s.host.activateAll();
    expect(s.host.get('x')?.state).toBe('error');
  });

  it('refuses plugins built for a newer API', async () => {
    const s = setup();
    s.host.register(plugin('future', { apiVersion: 2 }));
    await s.host.activateAll();
    expect(s.host.get('future')?.error?.code).toBe('plugin.apiVersion');
  });

  it('deactivating disposes registrations and deactivates dependents', async () => {
    const s = setup();
    const deactivate = vi.fn();
    s.host.register({ ...plugin('base'), deactivate });
    s.host.register(plugin('ext', { dependsOn: ['base'] }));
    await s.host.activateAll();
    await s.host.setEnabled('base', false);
    expect(deactivate).toHaveBeenCalledOnce();
    expect(s.commands.has('base.run')).toBe(false);
    expect(s.host.get('base')?.state).toBe('disabled');
    expect(s.host.get('ext')?.state).toBe('inactive');
    await s.host.setEnabled('base', true);
    expect(s.commands.has('base.run')).toBe(true);
  });

  it('respects disabled plugins from settings', async () => {
    const s = setup({ disabled: ['off'] });
    s.host.register(plugin('off'));
    await s.host.activateAll();
    expect(s.host.get('off')?.state).toBe('disabled');
    expect(s.commands.has('off.run')).toBe(false);
  });

  it('validates manifests', () => {
    const s = setup();
    expect(() => s.host.register(plugin('Bad Id'))).toThrow(/Invalid plugin id/);
    expect(() => s.host.register(plugin('ok', { version: 'eins' }))).toThrow(/Invalid version/);
    s.host.register(plugin('twice'));
    expect(() => s.host.register(plugin('twice'))).toThrow(/already/);
  });

  it('switches a package as a whole and leaves other plugins alone', async () => {
    const s = setup();
    s.host.register(plugin('tuner', { package: 'planning' }));
    s.host.register(plugin('tabs', { package: 'planning' }));
    s.host.register(plugin('glossary'));
    await s.host.activateAll();

    await s.host.setPackageEnabled('planning', false);
    expect(s.host.list().map((p) => [p.manifest.id, p.state])).toEqual([
      ['tuner', 'disabled'],
      ['tabs', 'disabled'],
      ['glossary', 'active'],
    ]);
    await s.host.setPackageEnabled('planning', true);
    expect(s.host.get('tuner')?.state).toBe('active');
    expect(s.host.get('tabs')?.state).toBe('active');
  });
});
