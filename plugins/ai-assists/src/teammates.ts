/** Ready-made AI teammates (texts are i18n keys below `ai-assists.presets.`). */
export const TEAMMATE_PRESETS = [
  { id: 'writer', name: 'ai-assists.presets.writer.name', instructions: 'ai-assists.presets.writer.instructions' },
  { id: 'planner', name: 'ai-assists.presets.planner.name', instructions: 'ai-assists.presets.planner.instructions' },
  { id: 'reviewer', name: 'ai-assists.presets.reviewer.name', instructions: 'ai-assists.presets.reviewer.instructions' },
  { id: 'researcher', name: 'ai-assists.presets.researcher.name', instructions: 'ai-assists.presets.researcher.instructions' },
] as const;
