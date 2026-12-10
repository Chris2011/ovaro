# Files

![Files](../../../../docs/screenshots/files.png)

Attachments on tasks – images, documents, videos, anything – and the Files tab of a project. Files are uploaded to the
server's file storage ([ADR-011](../../../../docs/adr/011-file-storage.md)); the workspace keeps only their address
(`ctx.services.get('files').upload(file)`). Links (https://…) can be attached too. The command `attachment.add` also
takes a small file as a `data:` address (the AI assistant and the remote API do that).
