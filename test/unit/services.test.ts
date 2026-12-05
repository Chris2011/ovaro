import { describe, expect, it } from 'vitest';
import type { Disposable } from '@/plugin-api';
import { createPluginContext, type ContextDeps } from '@/plugin-host/context';
import { getService, provideService } from '@/plugin-host/serviceRegistry';
import { createPinia, setActivePinia } from 'pinia';
import { createWorkspaceHistory, useWorkspaceStore } from '@/workspace/workspaceStore';
import { provideWorkspaceService } from '@/workspace/workspaceService';

declare module '@/plugin-api' {
  interface ServiceMap {
    'test.echo': (text: string) => string;
  }
}

describe('service registry', () => {
  it('provides, finds and withdraws a service', () => {
    const provided = provideService('test.echo', (text) => text);
    expect(getService('test.echo')('hi')).toBe('hi');
    expect(() => provideService('test.echo', (t) => t)).toThrow(/already provided/);
    provided.dispose();
    expect(() => getService('test.echo')).toThrow(/not available/);
  });

  it('core features register themselves: the workspace service refuses changes outside a command', async () => {
    setActivePinia(createPinia());
    const store = useWorkspaceStore();
    const history = createWorkspaceHistory(store);
    provideWorkspaceService(store, history, async () => '');
    const service = getService('workspace');
    expect(() => service.mutate((ws) => (ws.name = 'x'))).toThrow(/command/);
    await history.transact('rename', () => service.mutate((ws) => (ws.name = 'Renamed')));
    expect(service.get().name).toBe('Renamed');
    history.undo();
    expect(service.get().name).not.toBe('Renamed');
  });

  it('a service a plugin provides is withdrawn with the plugin', () => {
    const tracked: Disposable[] = [];
    const deps = { storageFor: () => ({}) } as unknown as ContextDeps;
    const manifest = { id: 'echo', name: 'echo', version: '1.0.0', apiVersion: 1 };
    const ctx = createPluginContext(deps, manifest, (d) => (tracked.push(d), d));
    ctx.services.provide('test.echo', (text) => text.toUpperCase());
    expect(ctx.services.get('test.echo')('hi')).toBe('HI');
    tracked.forEach((d) => d.dispose()); // what the host does on deactivation
    expect(() => ctx.services.get('test.echo')).toThrow(/not available/);
  });
});
