import { Emitter } from '@/shared/events';
import type { ApprovalStatus, Id } from './types';

/**
 * What happened in the workspace, emitted by the workspace commands after each change. Rules, the inbox and
 * plugins listen here instead of watching the store (MASTERPLAN 5.3).
 */
export type DomainEvent =
  | { type: 'task.created'; taskId: Id; projectId?: Id; sectionId?: Id }
  | { type: 'task.updated'; taskId: Id; changes: string[] }
  | { type: 'task.completed'; taskId: Id; completed: boolean }
  | { type: 'task.moved'; taskId: Id; projectId: Id; sectionId: Id }
  | { type: 'task.addedToProject'; taskId: Id; projectId: Id; sectionId: Id }
  | { type: 'task.assigned'; taskId: Id; assigneeId?: Id; previousId?: Id }
  | { type: 'task.dueChanged'; taskId: Id; dueOn?: string }
  | { type: 'task.fieldChanged'; taskId: Id; fieldId: Id }
  | { type: 'task.tagAdded'; taskId: Id; tagId: Id }
  | { type: 'task.approval'; taskId: Id; status: ApprovalStatus }
  | { type: 'task.deleted'; taskId: Id }
  | { type: 'comment.added'; storyId: Id; taskId?: Id; mentions: Id[] }
  | { type: 'story.liked'; storyId: Id; userId: Id }
  | { type: 'project.created'; projectId: Id }
  | { type: 'project.updated'; projectId: Id }
  /** `original`: its copy in the app it syncs with goes too; otherwise that stays and only the connection ends. */
  | { type: 'project.deleted'; projectId: Id; taskIds: Id[]; sectionIds: Id[]; original: boolean }
  | { type: 'section.updated'; sectionId: Id; projectId: Id }
  | { type: 'status.posted'; statusId: Id }
  | { type: 'message.posted'; messageId: Id }
  | { type: 'form.submitted'; formId: Id; taskId: Id };

export type DomainEventType = DomainEvent['type'];

export const domainEvents = new Emitter<DomainEvent>();
