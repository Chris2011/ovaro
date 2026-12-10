/**
 * The public plugin API of Ovaro – the only module plugins import from the app
 * (besides the UI library `@/shared/ui`). Anything not exported here is internal and may change.
 *
 * This is a barrel on purpose: it is a public boundary. It only re-exports, it holds no code.
 * Breaking changes to what it exports raise `API_VERSION`.
 */
import type { Plugin as HostPlugin } from '@/plugin-host/host';
import type { PluginContext } from '@/plugin-host/context';

export { API_VERSION } from '@/plugin-host/context';
export type { CommandInfo, Guide, PluginContext, PluginRoute } from '@/plugin-host/context';
export type { PluginManifest, PluginPermission } from '@/plugin-host/host';
export type { PackageId } from '@/plugin-host/packages';
export type { CommandSpec, JsonSchema } from '@/commands/registry';
export type { Disposable } from '@/shared/events';
export { AppError } from '@/shared/errors';
export { persisted } from '@/shared/persisted';
export { toBase64 } from '@/shared/base64';
export type { Result } from '@/shared/errors';
export type { GlossaryEntry } from '@/glossary/glossary';
export type { FaqEntry } from '@/help/faq';
export type { HelpDoc } from '@/help/helpSearch';
export type { Tour, TourStep } from '@/tours/tours';
export type { CornerItem } from '@/shell/cornerItems';
export type { CreateItem, Hub, NavItem, ProjectView, TaskSection } from '@/shell/slots';
export type { SettingsSection } from '@/settings/settingsSections';
export type { Toast, ToastKind } from '@/toast/toasts';
export type { UiMode } from '@/settings/settingsStore';
export type { PluginStorage } from '@/plugin-host/pluginStorage';
export type * from '@/workspace/types';
export type { Patch } from '@/commands/patches';
export type { DomainEvent, DomainEventType } from '@/workspace/events';
export * as queries from '@/workspace/queries';
export * as dates from '@/shared/dates';
export { detectDelimiter, parseCsv, toCsv } from '@/shared/csv';
export type { ProvideOptions, ServiceId, ServiceMap } from '@/plugin-host/serviceRegistry';
export type { ProjectMenuItem } from '@/projects/projectMenu';
export type { DataFile, DataFormat, ImportResult, WorkspaceFragment } from '@/formats/formats';
export type { FormatsService } from '@/formats/startFormats';
export type { WorkspaceService } from '@/workspace/workspaceService';
export { newId, COLORS } from '@/workspace/schema';
export { formulaValue } from '@/task/formula';
export { shiftPlan, type Dated, type Scheduled } from '@/workspace/schedule';
// Task widgets for views: they read the workspace and run commands themselves.
export { default as AssigneePicker } from '@/task/AssigneePicker.vue';
export { default as DueLabel } from '@/task/DueLabel.vue';
export { default as DuePicker } from '@/task/DuePicker.vue';
export { isRestorable } from '@/task/deleteTasks';
export { isStoredFile, type FilesService } from '@/files/files';
export type { LinkOption } from '@/task/linkSources';
export { default as ProjectPicker } from '@/task/ProjectPicker.vue';
export { default as ShiftDialog } from '@/task/ShiftDialog.vue';
export { default as FieldEditor } from '@/task/FieldEditor.vue';
export { default as TagPicker } from '@/task/TagPicker.vue';
export { default as MentionTextarea } from '@/task/MentionTextarea.vue';
export { default as ActivityFeed } from '@/task/ActivityFeed.vue';
export { default as ViewToolbar } from '@/projects/ViewToolbar.vue';
export { default as SectionCount } from '@/projects/SectionCount.vue';
export { default as AddFieldPopover } from '@/projects/AddFieldPopover.vue';
export { useViewConfig } from '@/projects/useViewConfig';

/** An Ovaro plugin: a manifest plus `activate(ctx)` and an optional `deactivate()`. */
export type Plugin = HostPlugin<PluginContext>;
