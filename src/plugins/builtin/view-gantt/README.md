# Plugin `view-gantt`

![Gantt view](../../../../docs/screenshots/gantt.png)

**For users:** the **Gantt** tab of a project shows a table of all tasks – with their subtasks, assignee, start
and due date, length in days and progress (share of completed subtasks) – next to a bar for each task.

- **Drag a bar** to move it, **drag an edge** to change start or due. With the keyboard: focus a bar and press
  Alt + ←/→ (move) or Alt + Shift + ←/→ (length).
- **Dependencies:** drag from the dot at the end of a bar onto another bar – that task now waits for the first.
  When you move a task later, every task waiting for it moves by the same number of days, so the gaps stay. One
  Undo takes it all back.
- **Critical path** outlines the chain of tasks that decides when the project ends: any delay there delays the
  project.
- **Save baseline** freezes today's plan. Turn on **Baseline** to see it as grey lines under the bars and compare.
- **Print** prints the table and chart.
