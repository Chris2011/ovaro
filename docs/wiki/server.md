# Server and accounts

Ovaro runs on a server you run yourself: the **Ovaro server** serves the app, the sign-in and the data, and keeps
the work in a **PostgreSQL** database and [attached files](#attached-files) in a file storage. Nothing is stored in the browser. You open your work on any device, and
everyone you invite sees the same data, live.

## Run it

You need Docker (or a host that runs Docker Compose, such as Coolify). The image holds the server and the app on port
8787; `compose.yaml` starts it together with PostgreSQL 17.

```bash
git clone https://github.com/Chris2011/ovaro.git
cd ovaro
cp .env.example .env       # then fill in the values below
docker compose up -d --build
```

Then open <http://localhost:8787> (or your address). The database keeps its data in the Docker volume `ovaro-db`, attached
files lie in `ovaro-files`.
The released image is `ghcr.io/chris2011/ovaro` – the same server with the app, for your own PostgreSQL:

```bash
docker run -d -p 127.0.0.1:8787:8787 -v ovaro-files:/data/files -e DATABASE_URL=postgres://… -e OVARO_PUBLIC_URL=https://… ghcr.io/chris2011/ovaro
```

On a server, put Ovaro behind a proxy with HTTPS. `compose.yaml` publishes the port only on that computer; a proxy on
the same Docker network reaches the container directly.

### With Coolify

Coolify deploys `compose.yaml` as it is:

1. Add a new resource from this repository (or your fork) with the build pack **Docker Compose**.
2. Set the environment variables below – at least `POSTGRES_PASSWORD`, `OVARO_PUBLIC_URL`, `OVARO_SECRET` and one
   sign-in.
3. Give the service `ovaro` your domain (port 8787). Coolify's proxy adds HTTPS.
4. Deploy. The database migrates itself at the start.

## Environment variables

| Variable                     | What it does                                                                                                                    |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`               | the PostgreSQL connection, e.g. `postgres://ovaro:secret@localhost:5432/ovaro` – required; `compose.yaml` builds it itself      |
| `POSTGRES_PASSWORD`          | `compose.yaml` only: the database password – required there                                                                     |
| `OVARO_PUBLIC_URL`           | the address people open, with `https://` on a server; the sign-in returns there (default `http://localhost:8787`)               |
| `OVARO_SECRET`               | any long random text; signs the short cookie of a sign-in in progress. Without it, a restart breaks sign-ins that are under way |
| `OVARO_ALLOWED_EMAILS`       | who may sign in without an invitation, comma-separated: `me@example.org`, `@example.org` (a whole domain) or `*` (anyone)       |
| `OVARO_GOOGLE_CLIENT_ID`     | sign-in with Google: the client ID (see below)                                                                                  |
| `OVARO_GOOGLE_CLIENT_SECRET` | sign-in with Google: the client secret                                                                                          |
| `OVARO_OIDC_NAME`            | another OpenID Connect provider: the name on the button (default "Single sign-on")                                              |
| `OVARO_OIDC_ISSUER`          | its issuer address (Ovaro reads `/.well-known/openid-configuration` there)                                                      |
| `OVARO_OIDC_CLIENT_ID`       | its client ID                                                                                                                   |
| `OVARO_OIDC_CLIENT_SECRET`   | its client secret                                                                                                               |
| `OVARO_RELAY_HOSTS`          | more https hosts the server may call for [connectors](connectors.md), comma-separated – e.g. your Redmine or a self-hosted Jira |
| `OVARO_S3_BUCKET`            | the bucket for [attached files](#attached-files); empty: they stay on the server                                                |
| `OVARO_S3_ENDPOINT`          | its service, e.g. `https://s3.eu-central-1.amazonaws.com`                                                                       |
| `OVARO_S3_REGION`            | its region (default `us-east-1`; Cloudflare R2: `auto`)                                                                         |
| `OVARO_S3_ACCESS_KEY`        | the access key with read, write and delete rights on the bucket                                                                 |
| `OVARO_S3_SECRET_KEY`        | its secret                                                                                                                      |
| `OVARO_FILES_DIR`            | without a bucket: the folder of attached files (default `files`; the image: `/data/files`)                                      |
| `OVARO_MAX_FILE_MB`          | the largest file people may attach, in MB (default `1024`)                                                                      |
| `OVARO_PORT`                 | the server's port (default `8787`)                                                                                              |
| `OVARO_STATIC`               | the folder of the built app (default `dist`; the image has it)                                                                  |
| `OVARO_HTTP_PORT`            | `compose.yaml` only: the port on this computer (default `8787`)                                                                 |
| `OVARO_DEV_LOGIN`            | `1` adds a sign-in with any e-mail address and no check – for development and tests only, never on a server others reach        |

`.env.example` lists them with short notes. Ovaro keeps no passwords: people sign in with their Google account or
your company's sign-in. Sessions last 30 days.

## Attached files

Images, documents, videos and everything else people attach lie in a **file storage**; the database only refers to
them. Without any set-up that is a folder on the server – with `compose.yaml` the Docker volume `ovaro-files`.

**A bucket** keeps the server's disk free. Any service that speaks S3 works – Cloudflare R2, Hetzner Object Storage,
AWS S3, Backblaze B2, or one you host yourself:

1. Make a **private** bucket – Ovaro checks who may read a file, nobody reaches the bucket itself.
2. Make an access key that may read, write and delete in it.
3. Set `OVARO_S3_ENDPOINT`, `OVARO_S3_BUCKET`, `OVARO_S3_ACCESS_KEY` and `OVARO_S3_SECRET_KEY` (and `OVARO_S3_REGION`
   if the service names one), then restart. The server's log says which storage it uses.

| Service       | `OVARO_S3_ENDPOINT`                             | `OVARO_S3_REGION` |
| ------------- | ----------------------------------------------- | ----------------- |
| Cloudflare R2 | `https://<account id>.r2.cloudflarestorage.com` | `auto`            |
| Hetzner       | `https://fsn1.your-objectstorage.com`           | `fsn1`            |
| AWS           | `https://s3.eu-central-1.amazonaws.com`         | `eu-central-1`    |

To move from the folder to a bucket later, copy the files of the folder into the bucket as they are (their names stay
the same) and set the variables. A proxy in front of Ovaro may allow less than `OVARO_MAX_FILE_MB`: Cloudflare's
proxy, for example, stops uploads at 100 MB on its free plan.

When an attachment or its task is deleted, its file goes a week later – until then undo brings it back.

## Sign-in with Google, step by step

1. Open the Google Cloud console (console.cloud.google.com) and choose or create a project.
2. **APIs & Services › OAuth consent screen**: give the app a name and a support address. Choose who may use it:
   only your organisation (internal) or any Google account (external).
3. **APIs & Services › Credentials › Create credentials › OAuth client ID**, type **Web application**.
4. Under **Authorized redirect URIs** add `<OVARO_PUBLIC_URL>/auth/callback/google`, e.g.
   `https://ovaro.example.org/auth/callback/google`. The address must match `OVARO_PUBLIC_URL` exactly.
5. Copy the client ID and the client secret into `OVARO_GOOGLE_CLIENT_ID` and `OVARO_GOOGLE_CLIENT_SECRET`.
6. Restart Ovaro. The sign-in page now shows **Sign in with Google**.

Any other OpenID Connect provider works the same way with the `OVARO_OIDC_*` values; its redirect URI is
`<OVARO_PUBLIC_URL>/auth/callback/oidc`. Ovaro asks only for `openid email profile` and refuses an address the provider
marks as not verified.

## Who may sign in

- An address in `OVARO_ALLOWED_EMAILS`. Put at least your own address there, so you can sign in the first time.
- Anyone who was invited: a person of some workspace with that e-mail address.

Everyone else sees "This account has no access yet". An account that sees no workspace yet gets an empty one of its
own, with itself as admin.

## Inviting people

**People › Invite** (or **Create › Invite**) adds a person with a name and an e-mail address. That is the invitation:
once they sign in with an account of that address, they see the workspace. Admins and members may invite.

| Role       | May                                                                                    |
| ---------- | -------------------------------------------------------------------------------------- |
| **Admin**  | everything: change roles and e-mail addresses, remove people, delete the workspace     |
| **Member** | change the work and invite people – but not change roles or addresses, nor make admins |
| **Guest**  | read only                                                                              |

Every change goes to the server at once and shows up live in every open window. When two people change the same
value at the same time, the first change wins and the other person sees a note – nothing is overwritten silently.
The top bar shows **Saving …** or **Offline**: changes made without a connection wait in the open window and go out
when the server is back. A reload in that time would lose them, so the browser asks first.

## Backups

A backup has two parts: the database, and the file storage (the volume `ovaro-files` or your bucket). The database as
a PostgreSQL dump:

```bash
docker compose exec db pg_dump -U ovaro ovaro > ovaro-backup.sql
```

Restore it into an empty database:

```bash
docker compose exec -T db psql -U ovaro ovaro < ovaro-backup.sql
```

The files:

```bash
docker compose cp ovaro:/data/files ./ovaro-files-backup
```

A single workspace can also be saved as a `.ovaro` file, with its files (up to 200 MB together): **More › Import & export › Export everything**
([Import and export](import-export.md)).
