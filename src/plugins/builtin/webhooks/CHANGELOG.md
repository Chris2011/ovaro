# Changelog – Webhooks

The plugin `webhooks`. Its version goes up only when the plugin itself changes: new features raise the minor
version, fixes and translations the patch version.

## [1.0.0] – 2026-12-06 · Ovaro 0.1.0

### Added

- Webhooks: Ovaro calls a web address (https) with a JSON POST when something happens in the workspace – task
  created, completed, changed, assigned or deleted, a comment, a new project, a status update, a form answer – or on
  every event.
- An optional secret signs each call (`X-Ovaro-Signature: sha256=…`, HMAC-SHA256 of the body).
- A test call, on and off per webhook, and the latest calls with their answer.
- Kept on this device only; the AI assistant and the remote API cannot add or change webhooks.
