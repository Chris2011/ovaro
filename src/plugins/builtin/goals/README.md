# Goals

![Goals](../../../../docs/screenshots/goals.png)

Company, team and personal goals for Ovaro. Open **Strategy › Goals**: switch between company, team and my goals, as a list or as a strategy map. A goal has an owner, a time period, a metric (initial, current and target value with a unit) and a status.

Progress comes from one source:

- **manual** – where the current value stands between initial and target,
- **sub-goals** – the weighted average of the sub-goals (weights on the goal page),
- **projects** – the average completion of the supporting projects (portfolios add their projects),
- **tasks** – the share of completed tasks (subtasks too) in those projects.

Post status updates and comments on the goal page. Progress maths: `progress.ts` (tested in `test/unit/goals.test.ts`).
