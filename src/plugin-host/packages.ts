/**
 * Feature packages: named groups of plugins that can be switched
 * on and off as a whole. Plugins without a package serve everyone (languages, help).
 * Names and descriptions live in en.json under `plugins.packages.<id>`.
 */
export const PACKAGES = ['planning', 'automation', 'strategy', 'knowledge', 'ai', 'developer'] as const;

export type PackageId = (typeof PACKAGES)[number];
