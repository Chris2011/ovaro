# ADR-011: Files in a file storage, not in the database

- **Status:** accepted (extends [ADR-010](010-server-first.md))
- **Date:** 2026-12-10

## Context

Attachments were `data:` addresses inside the workspace document: at most 2 MB each, part of every load, undo step and
change log, and kept in PostgreSQL. People want to attach images, documents and videos of any usual size.

## Decision

1. **The bytes lie in a file storage**: an S3 bucket – any service that speaks S3 (AWS, Cloudflare R2, Hetzner, MinIO …)
   – when `OVARO_S3_BUCKET` is set, otherwise a folder on the server (`OVARO_FILES_DIR`, a Docker volume). S3 is an
   interface many services share, so nobody is tied to one; the folder keeps a small Ovaro free of a second service.
   Signing an S3 request takes thirty lines (`server/storage.ts`), so there is no SDK.
2. **The database only refers to them**: the table `files` (name, type, size, workspace) and, in the attachment, the
   address `/api/workspaces/<workspace>/files/<id>`. The server enforces it: a `data:` address in a document or a change
   becomes a file before it is stored (`adoptFiles`, `adoptPatches`); those of before move out at the start.
3. **Through the server, not straight to the bucket**: whoever may open the workspace may read its files, nobody else –
   no public bucket, no signed links that leak, no CORS set-up. The server streams both ways (ranges too, so videos
   seek) and holds no file in memory. Types a browser could run as a page (HTML, SVG) are only downloaded.
4. **A file nothing points at any more goes after a week** (checked daily), so undo still finds it.
5. **A backup (`.ovaro`) holds the files** (up to 200 MB together), and bringing it in stores them again.

## Consequences

- A backup of the server is the database **and** the file storage.
- Files pass through the server, so its bandwidth counts; a proxy in front may limit uploads (Cloudflare: 100 MB).
- Moving from the folder to a bucket is copying the files over: their names are the same ids in both.
