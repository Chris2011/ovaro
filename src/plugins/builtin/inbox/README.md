# Inbox

![Inbox](../../../../docs/screenshots/inbox.png)

Notifications for the person using Ovaro (`meId`), built from domain events, plus `inbox.notify` for plugins whose
events the core does not emit (status updates, messages). Notifications of other people are stored too, so their inbox
works when you switch the current user. Every change runs inside an undoable command – a notification caused by a
command goes away when that command is undone. Open it at `/inbox`; J / K move, I archives, U toggles read.
