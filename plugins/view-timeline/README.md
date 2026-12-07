# Plugin `view-timeline` – Timeline and Gantt

Two project views on one time axis: the **Timeline** to plan by dragging, and the **Gantt** chart with a task
table, critical path and baselines.

## Timeline

![Timeline view](../../docs/screenshots/timeline.png)

**For users:** the **Timeline** tab of a project shows each task with dates as a bar from its start to its due
date, grouped by section. Milestones are diamonds.

- **Zoom** switches between days, weeks, months and quarters; **Today** scrolls to the red today line.
- **Drag a bar** to move it, **drag its left or right edge** to change the start or due date. With the keyboard:
  focus a bar and press Alt + ←/→ (move) or Alt + Shift + ←/→ (length).
- **Dependencies:** drag from the dot at the end of a bar onto another bar – that task now waits for the first.
  Arrows show who waits for whom; a red arrow means a task starts before the task it waits for is due.
- **Unscheduled** lists tasks without dates; **Schedule** plans one from today for three days.
- **Colour by** colours bars by project, assignee or a single-select field. Zoom and colouring are saved with the
  project.

## Gantt

![Gantt view](../../docs/screenshots/gantt.png)

The **Gantt** tab of a project shows a table of all tasks – with their subtasks, assignee, start and due date,
length in days and progress (share of completed subtasks) – next to a bar for each task.

- **Drag a bar** to move it, **drag an edge** to change start or due. With the keyboard: focus a bar and press
  Alt + ←/→ (move) or Alt + Shift + ←/→ (length).
- **Dependencies:** drag from the dot at the end of a bar onto another bar – that task now waits for the first.
  When you move a task later, every task waiting for it moves by the same number of days, so the gaps stay. One
  Undo takes it all back.
- **Critical path** outlines the chain of tasks that decides when the project ends: any delay there delays the
  project.
- **Save baseline** freezes today's plan. Turn on **Baseline** to see it as grey lines under the bars and compare.
- **Print** prints the table and chart.
