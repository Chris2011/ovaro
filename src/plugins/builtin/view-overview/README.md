# Project overview

![Project overview](../../../../docs/screenshots/overview.png)

The Overview tab of a project: what it is about (description, brief), how far it is (progress, milestones), who works
on it (roles) and where things are (key resources, connected goals and portfolios). Other plugins add sections through
`ctx.services.get('overview').registerSection({ id, component, props, order })`; the component gets `project`. The status
history comes from the `status-updates` plugin this way.
