# LiteAI 0.1.2-beta verification

## Desktop and layout

Built the Windows x64 release and launched the actual Tauri executable. The installed 0.1.1-beta session stayed open. The release process used a fixed QA application identifier and a separate WebView profile for automation. No user conversations or model files were removed. The earlier screenshots are labelled before-desktop and before-chat. See the [current desktop](0.1.2/desktop.png), [chat](0.1.2/chat.png), [settings](0.1.2/settings.png), [performance](0.1.2/performance.png) and [small display](0.1.2/small.png).

- Captured 18 current screens and two earlier views. Reviewed the model chooser, installed models, engine, setup, hardware, search, documents, prompts, comparison, cloud settings, performance, inspector, conversation controls, generated code and cancellation. Onboarding was captured on the first beta build. The final run reused the QA profile.
- Tested 1024 × 600, 1280 × 720, 1366 × 768 and 1920 × 1080 at 100%, 125% and 150% in WebView2 with device metrics emulation. All 12 combinations passed workspace width and bounding checks for the composer, send button, starter buttons, Settings and Close. This covers the workspace at each combination. Dialog captures used 1366 × 768. Windows display settings were unchanged.
- Switched between all three density options. The separate browser smoke suite tested theme, composer hit testing and quick prompts at 760 × 540, 1200 × 780 and 1366 × 768. One 760 px hit test failed during a resize under load. After waiting for the reloaded app, collapsed rail and clickable textarea instead of a fixed delay, the original hit assertion passed in three consecutive runs.
- Verified local qwen2.5:1.5b through Tauri and Ollama with LiteAI offline mode enabled and the WebView context offline. The first answer produced a labelled Python block. The second response grew across samples 1.2 seconds apart. Stop left a partial reply marked Stopped that returned after restart. The host network adapter remained enabled.
- 16 frontend tests passed, including the new density and Markdown checks. The Markdown test verifies KaTeX output, table cells, language label and exact text sent to a mock clipboard. It leaves the user's clipboard untouched. All 10 release Rust tests passed including opt-in tests for credential storage, rejected provider credentials and isolated Ollama startup. TypeScript, Biome, Rust formatting and Clippy passed. No real cloud credentials were supplied. Document import and model downloads were not repeated in this visual update.

## Resource measurements

Sampled the new process and descendants using scripts/measure.ps1, excluding the installed session and external Ollama service. CPU is normalized across logical processors. Summed working sets can double-count shared memory. Each row is a single run with about 15 seconds between samples.

| Low-memory view | Summed working set | Private working set | Rust private | CPU |
|---|---:|---:|---:|---:|
| 0.1.1 onboarding, prior run | 323.8 MiB | 76.4 MiB | 7.2 MiB | 0.05% |
| 0.1.2 onboarding, first build | 324.5 MiB | 79.1 MiB | 7.9 MiB | 0.05% |
| 0.1.2 final, restored chat | 271.2 MiB | 63.0 MiB | 7.6 MiB | 1.06% |
| 0.1.2 final, restored chat, 30 s warmup and 45 s sample | 112.3 MiB | 35.4 MiB | 7.8 MiB | 0.08% |

The comparable onboarding measurements differ by +0.7 MiB summed and +2.7 MiB private with unchanged CPU. The first final-build sample covered 10.8 to 26.9 seconds after launch. In a fresh run from 30.6 to 76.0 seconds, the summed working set fell from 265.4 to 112.3 MiB and private from 64.8 to 35.4 MiB. Each tree contained seven processes. WebView2 can reduce memory when unfocused. The last sample is not a sustained memory guarantee. No consistent large idle increase appeared in these limited measurements.

## Packaging

An overlapping launch locked the first build during bundling. A standalone rebundle reported missing bundle metadata. A subsequent full source build finished both installers before launching the binary and cleared those errors. The GNU linker still warns about multiple non-default manifests. Both installers are unsigned. Windows Installer administrative extraction returned 0 and included liteai.exe version 0.1.2-beta and WebView2Loader.dll. The MSI numeric version is 0.1.2.1. Full registration, upgrade and uninstall were not repeated on the active installation. No GitHub publication or upload.

The release folder contains the EXE, MSI, source ZIP, screenshot ZIP and SHA256SUMS.txt. The source includes project files, lockfiles, documentation, tests and screenshots. It excludes local dependencies, toolchains, compiled output, model weights and QA profiles.

---

# LiteAI 0.1.1-beta verification

Tested on this Windows 10 Home Single Language x64 laptop with an Intel Core i3-1115G4 (two cores, four logical processors), 8 GB RAM and Intel UHD Graphics. The installed app detected the processor and primary display adapter. Ollama reported CPU inference in the separate startup test. GPU detection does not imply GPU acceleration.

## Installation and local engine

The 0.1.0-beta NSIS setup matched its recorded SHA-256 hash. Its per-user installation returned 0. The uninstaller returned 0, removed the executable and uninstaller and preserved the database checksum. The final NSIS installer installed 0.1.1-beta and the live tests launched %LOCALAPPDATA%\LiteAI\liteai.exe. The final MSI passed administrative extraction through Windows Installer with exit code 0. Both liteai.exe and WebView2Loader.dll were present. MSI registration, upgrades and rollback were not tested.

Ollama was missing at first. Downloaded the official Windows installer for 0.40.26. Verified SHA-256 c9863bd8abebee1edc956b10513ee80e553e8a9e23c23b3b2ba342e9d4ffcd66 and a valid Ollama Inc. Authenticode signature before installation. The version endpoint returned 0.40.26. The LiteAI startup command was separately exercised on a temporary loopback port with cloud disabled. Two starts produced one child. The test stopped only that child.

Pulled [Qwen2.5 1.5B](https://ollama.com/library/qwen2.5:1.5b) through Ollama. The official catalog prefix matched. Ollama verified the digest, reported success and listed GGUF Q4_K_M, 1.5B, 986,061,892 bytes, context limit 32,768. Full digest 65ec06548149b04c096a120e4a6da9d4017ea809c91734ea5631e89f96ddc57b. LiteAI used 2048 tokens in low-memory mode. Other installed models were preserved.

## Measured resources

Each idle row shows the last of two samples for a separate installed app launch with the onboarding view idle and no loaded model. The test summed Windows working sets and private working sets over the process tree, including WebView2. CPU is the increase in process CPU time divided by elapsed wall time and logical processor count. The interval was about 15 seconds. There were seven application processes per run. These are individual samples with normal background activity, not statistically controlled averages.

| Run | Total working set | Private working set | Rust private | CPU |
| --- | ---: | ---: | ---: | ---: |
| Original installed 0.1.0-beta | 383.8 MiB | 147.6 MiB | 7.2 MiB | 0.18% |
| Installed 0.1.1-beta standard | 373.4 MiB | 140.3 MiB | 7.3 MiB | 0.05% |
| Installed 0.1.1-beta low memory | 323.8 MiB | 76.4 MiB | 7.2 MiB | 0.05% |

Low memory reduced private working set by 63.9 MiB (45.5%) and summed working set by 49.6 MiB (13.3%) versus standard. Shared pages can count repeatedly in the sum. The original target of under 200 MB summed working set was missed. The 2% idle CPU target was met in these samples. The comparison used the installed beta before the final CPU sampling and runner accounting corrections. The rendering options were unchanged in the final build.

Software rendering and V8 size optimization take effect on restart. An inactive WebView2 gets a lower memory target where supported. The application defers Markdown formatting during low-memory streams, caps CPU threads by default, pauses periodic refresh while hidden and defers older chat content. Hardware readings use a second initial CPU sample. The engine monitor includes llama-server when its parent is Ollama.

## Real desktop session

The live harness launched the installed program with a temporary WebView2 profile, attached to its WebView2 and set a 1366 × 768 content viewport. It used the actual Tauri IPC and installed Ollama service. No response fixtures were active. The app's Offline mode was enabled and Playwright set the WebView2 context offline. This verifies the local path without frontend network access. The host network adapter was left enabled, so this is not a physical network-disconnection test.

- Time to visible composer in the final run was 1.657 s including harness attachment. A separate run under load took 3.509 s. The three-second target is not guaranteed. Window handle creation alone was not counted as interactive startup.
- A cold prompt asking about the sky streamed visible text after 3.488 s as observed by the harness. LiteAI reported first response content at 3.340 s, 14.1 tokens/s and 7.3 s total. The speed uses Ollama evaluation count and duration. The test checks response delivery and relevance, not scientific accuracy.
- During a second, longer generation, filling and verifying a draft took 19 ms. This is a scripted interaction measurement, not an input latency percentile. The final sample measured 315.9 MiB summed and 83.1 MiB private for LiteAI. Ollama including its runner separately measured 1127.4 MiB summed and 1088.5 MiB private. These are point samples, not peaks.
- The longer reply continued while the user scrolled away. Jump to latest returned to the end, Stop preserved partial output, and the interrupted status and draft survived restart. The older chat loaded when selected. Test cleanup checks exact test prompts before clearing the dedicated test session.
- An initial restart exposed simultaneous SQLite setup writes. Schema checks now bypass writes on current databases, migrations take an immediate transaction and documents load after workspace initialization. A regression test opens five concurrent connections. The previously recorded messages were recovered.
- A dropped Markdown test document was indexed, the model identified a unique project code, and the matching source excerpt was visible. The index was then removed.

## Automated checks and limitations

14 frontend tests passed. The extended Rust run passed 10 tests with the opt-in Windows, credential, engine and provider tests enabled. The default Rust command excludes the three environment-dependent cases. TypeScript, Vite production build, Biome error-level linting, Rust formatting, Clippy and three-size browser smoke checks ran successfully during this development pass.

An initial OpenRouter probe returned a public model list for a bad key. LiteAI now verifies the authenticated key endpoint first. OpenAI, Gemini and OpenRouter all rejected the deliberately invalid token in the repeat test. A separate disposable Windows credential was created, read, replaced and removed. No real user credential was read or used for testing. No successful authenticated cloud inference, billing, quota recovery or streaming was tested.

Windows packages are unsigned. The portable Rust GNU build produced a linker warning about multiple non-default manifests. The produced app launched and ran on this machine. Validate with the MSVC workflow and a clean Windows 11 system before release. No remote workflow or publication was triggered.
## Additional final checks

The generated one-page searchable PDF contained a unique observatory project code. A first assertion inspected only the introduction of a multi-paragraph answer. After correcting the harness to inspect the response separately from its source, both contained the expected code. The PDF index was removed. Qwen2.5 1.5B and Qwen2.5 Coder 1.5B both produced the requested Python print statement in sequential comparison. The first ran in 1.6 seconds, the second in 11.0 seconds including model loading. Both reported 10.4 tokens/s. This brief exercise verifies routing, not relative model quality.

Test conversations and dedicated document indexes were removed. The last two launches verified a clean local workspace with Qwen2.5 1.5B selected and low-memory mode enabled. No cloud credential was left by the credential test.

[Workspace](desktop.png) · [Live response](chat.png) · [Document](document.png) · [PDF](pdf.png) · [Model comparison](compare.png) · [Hardware readings](performance.png)
