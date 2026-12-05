# Reporting

![Reporting](../../../../docs/screenshots/dashboard.png)

Dashboards with charts. Universal dashboards live under **Strategy › Reporting**; every project gets a **Dashboard** tab (created with charts of incomplete tasks by section and assignee, upcoming tasks and a burn-up), and portfolios show theirs through the `reporting` service.

A chart has a source (tasks, projects, goals, time), a grouping (section, assignee, project, completion, due date, week, an option field, status …) and a measure (count, sum or average of a number field, estimated or tracked time). Click a bar to see what is behind it. Aggregation: `aggregate.ts` (tested in `test/unit/reporting.test.ts`).
