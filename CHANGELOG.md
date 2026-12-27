# 0.1.2-beta

- Compact is the new default. Choose Comfortable or Spacious in Settings under Appearance. Existing saved font and width preferences remain in place, with an 820 px reading width limit.
- Reduced navigation, sidebar and composer dimensions. Added a neutral send button, attachment chips, hover and keyboard actions, and per-chat reading position during a session.
- Added language labels and copy feedback to fenced code. Improved table spacing and equation overflow handling.
- Added CPU and RAM meters, download progress bars and category navigation for settings. Low-memory mode and system motion preferences suppress transitions.
- Lowered minimum window dimensions for scaled laptop displays. Added isolated desktop checks in scripts/visual.mjs and frontend tests for density and Markdown.

Local Windows beta. No publication.

# 0.1.1-beta

Suggested release description

LiteAI adds a neutral charcoal interface, local Qwen chat verified on an 8 GB laptop, a lower-memory Windows renderer, and a searchable SQLite message index. Explore performance in a side panel, compare installed models sequentially and attach local documents. Optional cloud connections store credentials in Windows Credential Manager and request confirmation before sending prompts.

The release fixes concurrent database initialization and verifies OpenRouter credentials separately from public model discovery. It remains unsigned. Read the verification report before deploying.

# 0.1.0-beta

Suggested release notes

LiteAI brings private local chat to Windows through Ollama. Choose an installed model or explore small Qwen models with memory guidance. Chat with local text documents, review retrieved excerpts, and benchmark responses on your own computer.

This early beta needs Windows compatibility testing. Read DEVELOPMENT_STATUS.md before installing. Ollama and model weights are separate.