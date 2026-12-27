# 0.1.2-beta interface

Open Settings and choose Compact, Comfortable or Spacious under Appearance. Chat text and code size are separate preferences. Compact uses a 46 px header, 224 px sidebar, 50 px collapsed rail and 34 px navigation controls. The chat defaults to 15 px at 800 px wide for a new workspace. For less motion, enable Disable animations or Low memory. Windows reduced-motion preferences also apply.

Hover over a history row or tab to its actions to open conversation options. Selecting another chat saves your reading position for the current session. The down arrow resumes following the latest output. Code blocks show their language when the model supplies one.

After the Windows release build and both bundlers have exited, use `node scripts/visual.mjs` with the 0.1.2-beta binary. This launches the WebView with a temporary browser folder and uses the fixed .ui-test-012 app data suffix. It requires the local qwen2.5:1.5b model. It saves test conversations and screenshots and uses the same Ollama service as normal sessions. The separate app profile is for local QA only. Credential Manager and Ollama are shared. Never use real secrets in these tests.

# Setup and developer guide

## On this laptop

Launch LiteAI from Start. The EXE installer places the program and its WebView2 loader in %LOCALAPPDATA%\LiteAI. Ollama is installed separately. The local model used for testing is qwen2.5:1.5b. If another model appears, choose that exact tag in the title bar. No terminal, login or API key is required for local chat.

On another Windows x64 computer, compare the setup file to release/SHA256SUMS.txt from a trusted build and run one installer. The beta is unsigned. Install [Ollama](https://ollama.com/download/windows) separately. Choose **Models** and confirm one download. A running Ollama server must be available on 127.0.0.1 port 11434. Use Settings → Engine to check again. The Start Ollama control is available for the default per-user installation when disconnected.

## Everyday use

- Press Enter to send and Shift+Enter for another line. Escape stops a reply or closes the open dialog. Scroll up to read earlier messages and choose Jump to latest to resume automatic scrolling.
- Ctrl+N creates a chat. Ctrl+K searches commands, models and chat text. Ctrl+, opens Settings. Use the conversation menu to rename, pin, archive or export Markdown. Search includes archived conversations.
- Use Documents or drop a text PDF, Markdown or UTF-8 TXT file onto the workspace. Inspect Source excerpts before trusting an answer. The index keeps up to three 700-character text blocks per question. A broad question can miss later sections. Scans require separate OCR.
- Models → Compare models runs two installed models in sequence. The activity button opens live readings. Performance contains the benchmark menu. Short prompts and a 2048-token context are reasonable starting points for 8 GB. Close memory-intensive apps if the estimate flags high risk.
- Settings → Prompts supports favorites, categories and variables like {{topic}}. JSON import and export exchange lists of prompt text. Settings → Assistant instructions saves presets. The Malayalam option covers primary workspace controls. Advanced dialogs are in English.
- Settings → Cloud connects OpenAI, Gemini or OpenRouter. Credentials are optional and saved via Windows Credential Manager. Check the selected model is chat-capable. Cloud assignment lasts for the current session. Confirmation is required for each send. Responses may incur charges. Do not paste secrets into prompts or attach private files to cloud workflows.
- Stop existing requests before switching to offline mode. Use local models already on disk. Offline mode does not disable other Windows applications or control an independently launched Ollama service.

## Maintenance

The app keeps data under %LOCALAPPDATA%\com.primeadarsh.liteai. Close the application and back up this folder before updating. Use Export workspace for unencrypted chat and preference JSON. It excludes credentials, temporary chats and raw document indexes. Remove saved keys in Cloud and remove document indexes separately. Uninstallation can preserve the database. Never open an older app against a migrated database without a backup.

## Building

Install Node 24+, stable x64 Rust MSVC, Windows SDK and Visual Studio C++ build tools. From the folder containing package.json use npm ci, then npm run tauri -- dev. The frontend alone cannot contact Ollama.

```powershell
npm run lint
npm test
npm run build
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo clippy --release --locked --manifest-path src-tauri/Cargo.toml
cargo test --release --locked --manifest-path src-tauri/Cargo.toml
npm run tauri -- build --bundles nsis,msi
./scripts/checksums.ps1
```

Run browser tests with BROWSER_PATH set to a Chromium executable and npm run smoke. The default Rust tests do not contact cloud services. Adding -- --include-ignored runs explicit integration tests including invalid-token probes, a temporary Windows credential and a separate loopback Ollama server. Use a dedicated test account for these.

scripts/live.mjs uses a fresh WebView2 profile and an ephemeral debugging endpoint for each test launch. Use only on a dedicated empty test profile. It exercises the real installed application, uses local models, changes settings and writes test chats. The clean mode checks the test prompts before removing the test conversations. Run node scripts/live.mjs test, then clean, pdf, document or compare as needed. The compare case requires qwen2.5-coder:1.5b as well. Never run the fixture server in scripts/desktop-smoke.mjs against a production Ollama port.

For memory, use scripts/measure.ps1 after restarting in each rendering mode. Test with no other LiteAI process running. scripts/sample.ps1 separately measures the application tree and Ollama including its llama-server child. See verification.md for interpretation.

## Project map

React draws the window. Zustand tracks the live engine. Tauri passes approved requests to Rust. engine.rs handles loopback HTTP and cancellation. engine/cloud.rs implements credential-backed cloud requests. store.rs handles local documents and migrations. history.rs separates message rows from workspace metadata and provides full-text search. runtime.rs configures the low-memory renderer, GPU detection and local engine startup. See CONTRIBUTING.md for future versions.