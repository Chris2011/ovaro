# AI assistant

![The AI assistant](../../../../docs/screenshots/ai-assistant.png)

Chat with an AI model that runs on your own computer – Ollama, LM Studio, LiteLLM or any OpenAI-compatible server.
A wizard sets it up and helps you find a model. The assistant knows your workspace, answers from Ovaro's help and can
create and change tasks, projects and more through Ovaro's commands – always after you say yes; all changes of one
answer are undone with one <kbd>Ctrl</kbd>+<kbd>Z</kbd>. Open it with **Ask AI** or Tab+J.

Other plugins use the model too (`ctx.services.get('ai')`): the [AI helpers](../../../../plugins/ai-assists/README.md), rules and AI
teammates. Nothing leaves your computer except the calls to the model server you chose; the dev server's proxy
(`server/proxy.ts`) reaches servers that refuse calls from web pages.
