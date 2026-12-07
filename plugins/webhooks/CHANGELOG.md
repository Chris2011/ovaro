# Changelog – Webhooks

The plugin `webhooks`. Its version goes up only when the plugin itself changes: new features raise the minor
version, fixes and translations the patch version.

## [1.1.1] – 2026-12-07

### Changed

- The webhooks are kept with your account (on the Ovaro server), the page says so.

## [1.1.0] – 2026-12-06

### Changed

- An installable plugin now: it no longer comes with Ovaro. Install it from the plugin portal
  (<https://chris2011.github.io/ovaro/>) – copy its address and paste it under **More › Plugins › Install** – or from
  the list there. Your data of it stays in the workspace and shows again once it is installed.
- Has its own icon.

## [1.0.0] – 2026-12-06 · Ovaro 0.1.0

### Added

- Webhooks: Ovaro calls a web address (https) with a JSON POST when something happens in the workspace – task
  created, completed, changed, assigned or deleted, a comment, a new project, a status update, a form answer – or on
  every event.
- An optional secret signs each call (`X-Ovaro-Signature: sha256=…`, HMAC-SHA256 of the body).
- A test call, on and off per webhook, and the latest calls with their answer.
- Kept on this device only; the AI assistant and the remote API cannot add or change webhooks.
