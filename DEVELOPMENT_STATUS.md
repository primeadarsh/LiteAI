# LiteAI 0.1.2-beta

[Verification record](docs/verification.md) · [Benchmarks](docs/benchmarks/README.md) · [Windows development](docs/guide.md) · [Changelog](CHANGELOG.md)

## Completed and exercised

- Local Qwen generation through Ollama, streaming, draft input, cancellation, offline WebView requests, restart recovery and lazy SQLite history.
- Indexed text and searchable PDF excerpts, sequential two-model comparison and hardware diagnostics.
- Compact, Comfortable and Spacious layouts, Markdown with code and equations, prompts, theme options and a performance drawer.
- Windows Credential Manager test roundtrip, invalid provider credential checks and local-only routing tests.

## Experimental or partially verified

- OpenAI, Gemini and OpenRouter need authenticated generation and billing-error tests. No credentials ship with the application.
- The memory estimate uses available RAM, model size, context and thread count. It cannot fully account for shared graphics memory or model-specific caches. Malayalam covers primary workspace controls.
- Offline checks blocked WebView network access and enabled LiteAI's offline setting. The physical network adapter stayed enabled.

## Roadmap

1. Verify signed MSVC packages on clean Windows 10 and 11 systems, including full MSI install, repair, upgrade and removal. Investigate the GNU linker resource-manifest warning.
2. Reduce the summed working set further. Profile long histories and rendering on multiple computers. Visited chats stay resident until exit.
3. Collect reproducible community hardware reports. Improve per-model cache estimates and clarify interrupted download recovery.
4. Isolate PDF parsing, improve retrieval and test more accessibility workflows. Current indexing uses lexical matching on one document. Scans need external OCR.

OCR, additional document formats, automated updates and Linux or macOS support are proposals. No delivery dates are promised.