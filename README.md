<div align="center">
<img src="public/logo.svg" width="64" alt="LiteAI logo">

# LiteAI

**Intelligence within reach.**

A local AI workspace for everyday Windows computers.

[![Release](https://img.shields.io/badge/version-0.1.2--beta-72e5bc)](https://github.com/primeadarsh/LiteAI/releases/tag/v0.1.2-beta)
![Windows x64](https://img.shields.io/badge/Windows-x64-303030)
[![License](https://img.shields.io/badge/license-MIT-303030)](LICENSE)
[![Desktop stack](https://img.shields.io/badge/Tauri_2-Rust_%2B_React_%2B_TypeScript-303030)](docs/guide.md)

**[Download LiteAI for Windows](https://github.com/primeadarsh/LiteAI/releases/download/v0.1.2-beta/LiteAI_0.1.2-beta_x64-setup.exe)** · [Release notes, MSI and checksums](https://github.com/primeadarsh/LiteAI/releases/tag/v0.1.2-beta)

Unsigned beta · Ollama and model weights are separate downloads

</div>

![LiteAI with a local Qwen model selected](docs/screenshots/desktop.png)

[Installation](#install-on-windows) · [Features](#what-you-can-do) · [Benchmarks](#measurements-on-an-8-gb-laptop) · [Privacy](PRIVACY.md) · [Build](docs/guide.md#building) · [Contribute](CONTRIBUTING.md)

LiteAI is an open-source desktop interface for [Ollama](https://ollama.com/). Check how much memory is available, choose a model, ask a question and watch the response stream. Once the local engine and weights are installed, local chat works without a cloud account or a dedicated graphics card on the tested laptop.

## Why I built LiteAI

I'm Adarsh Udayan, an engineering student working on an Intel Core i3 laptop with 8 GB of RAM. Getting started with local AI can mean learning terminal commands and configuring an engine before you know which model your computer can handle. I wanted students, developers and others on modest hardware to be able to answer that question from the same window where they chat.

**My goal is to make local AI accessible, understandable and practical on everyday hardware.** That means clear setup steps, local processing by default, a choice about what leaves the machine, and honest measurements of what the software uses. Hardware reports and contributions help extend that work beyond a single laptop.

## Install on Windows

1. Download the [Windows x64 EXE](https://github.com/primeadarsh/LiteAI/releases/download/v0.1.2-beta/LiteAI_0.1.2-beta_x64-setup.exe) and [SHA256SUMS.txt](https://github.com/primeadarsh/LiteAI/releases/download/v0.1.2-beta/SHA256SUMS.txt) into the same folder. The [MSI](https://github.com/primeadarsh/LiteAI/releases/download/v0.1.2-beta/LiteAI_0.1.2-beta_x64_en-US.msi) is an alternative with limited installation testing. Choose one installer.
2. Verify the file as described below. This beta is **unsigned**. Windows may display a warning. Only proceed if you trust its origin. Keep Windows security protections enabled.
3. Run setup, open LiteAI and choose **Get started** for a hardware check. WebView2 is required and its installer may need internet access.
4. Install [Ollama for Windows](https://ollama.com/download/windows) separately, or start it if already installed. In LiteAI open **Settings → Engine → Check again**.
5. Open **Models**. Choose an installed chat model or approve a download. On an 8 GB computer try `qwen2.5:1.5b` when there is enough free memory. Check the [model license and size](https://ollama.com/library/qwen2.5:1.5b) first. Other programs compete for RAM.
6. Start a chat, type a question and press **Enter**. **Shift+Enter** inserts a line. **Esc** stops a response. Use **Ctrl+K** to find chats and commands.

Tested on Windows 10 x64 with 8 GB RAM, Intel UHD Graphics and SSD storage. Windows 11 x64 is a target. Minimum hardware depends on the model and context length. Back up existing [local data](docs/guide.md#maintenance) before upgrading.

<details>
<summary>Verify your download with PowerShell</summary>

Open PowerShell in the download folder. For the MSI, substitute its exact filename.

```powershell
$file = 'LiteAI_0.1.2-beta_x64-setup.exe'
$actual = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash
$expected = Get-Content SHA256SUMS.txt | Where-Object { $_.EndsWith("  $file") }
if (!$expected -or $actual -ne ($expected -split '  ')[0]) { throw 'Missing or mismatched checksum. Stop here.' }
'Checksum matches'
```

A matching digest checks file integrity. It cannot establish publisher identity on its own.

</details>

## What you can do

| Workflow | In LiteAI |
|---|---|
| Study from a document | Attach one searchable PDF, Markdown or UTF-8 text file. Check up to three retrieved excerpts against the source. Scanned PDFs need external OCR. |
| Write and review code | Stream answers, cancel, retry or continue. Read Markdown, tables and equations, then copy labelled code blocks. Review generated code before running it. |
| Organize conversations | Search SQLite history, pin, rename, archive and export chats. Older conversations load on demand. Temporary chat skips conversation storage. |
| Tune a modest computer | Inspect CPU, RAM, GPU and available storage. Compare estimated requirements, download models, see loaded models and unload them. GPU detection does not guarantee acceleration. |
| Compare models | Run two installed models sequentially. Benchmark a prompt and inspect first-text timing and evaluation speed. Adjust context, threads and generation options. |
| Customize the workspace | Choose Compact, Comfortable or Spacious, use a light, dark or system theme, and save reusable prompts and instructions. |

![A local answer with a retrieved document excerpt](docs/screenshots/document-chat.png)

<details>
<summary>Explore the desktop in screenshots</summary>

| Local conversation | Model management |
|---|---|
| ![Chat](docs/screenshots/chat.png) | ![Models](docs/screenshots/models.png) |
| **Hardware check** | **Memory guidance** |
| ![Hardware](docs/screenshots/hardware.png) | ![Fit estimates](docs/screenshots/chooser.png) |
| **Performance** | **Sequential comparison** |
| ![Performance](docs/screenshots/performance.png) | ![Compare](docs/screenshots/compare.png) |
| **Appearance** | **Low-memory controls** |
| ![Settings](docs/screenshots/settings.png) | ![Low memory](docs/screenshots/low-memory.png) |
| **Light theme** | **Document retrieval** |
| ![Light](docs/screenshots/light.png) | ![Document](docs/screenshots/document-chat.png) |

</details>

### Privacy and optional providers

Local chat uses Ollama on loopback. LiteAI has no analytics or login requirement. Conversations and document excerpts are **unencrypted on disk**. Removing a document index leaves previously saved chat excerpts. Verify the configuration of the local engine separately.

Optional OpenAI, Gemini and OpenRouter connections are experimental. Windows Credential Manager holds saved keys. Confirming a cloud request sends instructions, recent context and your prompt to the provider and may incur charges. Document chats are blocked from cloud submission. Authenticated generation still needs end-to-end testing. Read the [privacy boundaries](PRIVACY.md) and [security notes](SECURITY.md).

## Measurements on an 8 GB laptop

HP 250 G8 · Intel Core i3-1115G4 · Intel UHD · Windows 10 x64

The paired launch measurements below used **0.1.1-beta**. The first 0.1.2-beta low-memory onboarding check measured **79.1 MiB private**, **324.5 MiB summed working set** and **0.05% CPU**. A separate 45-second restored-chat check averaged **0.08% CPU**. Memory varies with focus, startup work and model state.

![Standard and low-memory launch measurements](docs/benchmarks/idle.svg)

Low-memory mode uses software rendering after restart, limits context to 2,048 tokens, shortens idle model residency and renders plain text while streaming. The earlier paired samples showed **45.5% less private working set** and **13.3% less summed working set**. Shared pages may be counted more than once. These are application measurements including WebView2. **Ollama and its model require additional RAM.**

![Local Qwen inference sample](docs/benchmarks/inference.svg)

The 0.1.2-beta [document example](docs/screenshots/document-chat.png) recorded 12.8 tokens/s and 7.87 s to first text. The prompt and context differ from the earlier sky question. See [benchmark methodology and results](docs/benchmarks/README.md) and the [verification log](docs/verification.md).

## Choosing a workflow

| | LiteAI with local weights | Ollama CLI with local weights | Hosted chat such as ChatGPT |
|---|---|---|---|
| Best fit | A visual workspace with memory estimates | Terminal users and scripts | Users who prefer remote inference |
| Setup | Desktop app, Ollama and model | Ollama and model | Supported client and internet access |
| Model control | Installed models, downloads and fit guidance | Run, pull, list and remove models with commands | Provider controls available models and access |
| Documents and monitoring | Local excerpt search, resource readings and per-response stats | Supply context through your workflow and inspect loaded models with `ollama ps` | File tools depend on the service and plan |
| Connectivity | Local chat after setup, no LiteAI account | Local models run on-device. Cloud models require sign-in | Hosted requests go to the provider |
| Source | MIT application code | [Ollama repository](https://github.com/ollama/ollama) | Service terms and access vary |

Checked 27 December 2026 against the [Ollama CLI](https://docs.ollama.com/cli), [local configuration](https://docs.ollama.com/faq), [Ollama cloud guide](https://docs.ollama.com/cloud) and [ChatGPT capabilities](https://help.openai.com/en/articles/9260256-chatgpt-capabilities-overview).

Cross-application performance has not yet been benchmarked under identical conditions. Generation speed depends mainly on the hardware, model and engine. LiteAI focuses on interface overhead and making those choices visible.

## Architecture

```mermaid
flowchart LR
  U[User] --> UI[React and TypeScript]
  UI --> T[Tauri commands]
  T --> R[Rust backend]
  R <--> O[Ollama on loopback]
  R <--> DB[(SQLite and FTS5)]
  R --> D[Document extraction]
  D --> DB
  R --> H[Hardware readings]
  H --> F[Frontend model fit estimate]
  F --> UI
  R -. confirmed cloud chat .-> C[Optional providers]
  R <--> K[Windows Credential Manager]
```

Rust sends streamed text back through Tauri channels. SQLite separates workspace metadata from messages. The interface combines model sizes and free memory to estimate suitability. [Developer guide](docs/guide.md) · [Windows checks](https://github.com/primeadarsh/LiteAI/actions/workflows/windows.yml) · [Contributing](CONTRIBUTING.md)

## Beta status and roadmap

- **Working today** · Local Qwen chat, retrieval, persistence, model comparison and resource monitoring. See [release notes](CHANGELOG.md).
- **Experimental** · Cloud providers, heuristic memory estimates and partial Malayalam workspace labels.
- **Open work** · Signed installers, clean MSI lifecycle testing, physical network isolation, further working-set reductions, isolated PDF parsing, keyboard and screen-reader checks, and broader hardware coverage. OCR and additional platforms remain proposals. See [development status](DEVELOPMENT_STATUS.md).

Original LiteAI code © 2026 [Adarsh Udayan](https://github.com/primeadarsh), released under the [MIT License](LICENSE). [Third-party components](THIRD_PARTY.md), Ollama and model weights have separate terms. LiteAI is independent of the model and engine publishers.