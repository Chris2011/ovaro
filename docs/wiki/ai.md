# Ovi and the AI assistant

## Ovi, your guide

Ovi is a round, friendly check mark in the bottom-right corner. Click him for help with the page you are on, your
daily brief (what is overdue, due today, waiting), a keyboard tip or an answer from the help. Now and then he
notices something that could help – an overdue task, a project without a status update – and offers to do it. He
never takes over: every hint has **Not now** and **Don't show again**, you can make him quieter, and you can switch
him off in the settings. More: [Ovi – the guide](../../src/plugins/builtin/guide/README.md).

## AI assistant – with your own model

Chat with an AI model that runs on your own computer – Ollama, LM Studio, LiteLLM or any OpenAI-compatible server. A
wizard helps you set it up and find a model. The assistant knows your workspace, answers from Ovaro's help and can
create and change tasks, projects and more – always after you say yes, and all changes of one answer are undone with
one <kbd>Ctrl</kbd>+<kbd>Z</kbd>. No account with an AI service: what the assistant reads of your workspace goes only
to the model server you choose.
More: [AI assistant](../../src/plugins/builtin/ai-assistant/README.md).

![The AI assistant](../screenshots/ai-assistant.png)

## AI helpers and AI teammates

The **[AI helpers](../../plugins/ai-assists/README.md)** add buttons to summarise a task, suggest
subtasks, improve a text or draft a status update. **AI teammates** are people in the workspace you assign work to;
the model does it and reports back in the task. A [rule](../../src/plugins/builtin/rules/README.md) can ask the AI
too.

Programs and agents outside Ovaro (Claude Code and others) use it through the [remote control](remote-api.md).
