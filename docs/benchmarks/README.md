# Measurements on everyday hardware

HP 250 G8 with an 11th-generation Intel Core i3-1115G4 (two cores, four logical processors), 8 GB RAM, integrated Intel UHD graphics, SSD and Windows 10 Home Single Language x64. Ollama 0.40.26 reported CPU inference during the isolated engine check. GPU detection alone says nothing about acceleration.

## Application overhead

![Idle comparison](idle.svg)

| Version and view | Private working set | Summed working set | CPU |
|---|---:|---:|---:|
| 0.1.1 Standard onboarding | 140.3 MiB | 373.4 MiB | 0.05% |
| 0.1.1 Low-memory onboarding | 76.4 MiB | 323.8 MiB | 0.05% |
| 0.1.2 Low-memory onboarding | 79.1 MiB | 324.5 MiB | 0.05% |
| 0.1.2 Restored chat, short run | 63.0 MiB | 271.2 MiB | 1.06% |
| 0.1.2 Restored chat, warm run | 35.4 MiB | 112.3 MiB | 0.08% |

All versions here are betas. One launch per row. The comparable 0.1.1 runs started on onboarding without a loaded model. The two reductions are (140.3 − 76.4) / 140.3 = **45.5%** and (373.4 − 323.8) / 373.4 = **13.3%**. The CPU rates rounded to the same value. No paired token-rate benefit was established.

[measure.ps1](../../scripts/measure.ps1) identifies the launched process and its descendants through Windows CIM. Each historical run included seven processes with WebView2. Private working set counts resident private pages. Summing working sets also includes shared pages, potentially more than once. These values exclude the separately running engine. CPU is the change in user plus kernel time divided by wall time and logical processor count. Default sampling starts after a 10 s warmup and lasts about 15 s. The table uses the last memory observation. The warm run used 30 s plus 45 s and fell from 64.8 MiB private to 35.4 MiB. Focus, paging and other applications can change the results substantially.

## Local inference

![Inference metrics](inference.svg)

Ollama verified the downloaded GGUF `qwen2.5:1.5b`, Q4_K_M, 986,061,892 bytes, digest `65ec06548149b04c096a120e4a6da9d4017ea809c91734ea5631e89f96ddc57b`. Low-memory context was 2,048 tokens. Evaluation speed uses Ollama's evaluation count divided by evaluation duration. The UI first-content timer includes request preparation. Playwright observes rendered WebView2 text later.

| Run | Prompt and outcome |
|---|---|
| 0.1.1, cold | “Explain why the sky is blue in three short sentences.” One response, 14.1 tokens/s, first content 3.340 s, visible at 3.488 s, total 7.3 s. |
| 0.1.1, second request | “Write a numbered list of 100 different study tips. One detailed sentence per line.” One automated draft fill and read took 19 ms. Ollama and runner together sampled 1,088.5 MiB private, 1,127.4 MiB summed. This is neither peak usage nor a keystroke latency percentile. |
| 0.1.2, document | “Which code identifies the observatory project?” One [actual answer](../screenshots/document-chat.png) with synthetic Markdown context, 12.8 tokens/s, first text 7.870 s, total 11.5 s. Model residency before the prompt was not logged. |

These prompts serve different purposes. Do not infer a version speedup or regression. The WebView offline exercise left Windows networking enabled. See [verification](../verification.md) for the test boundaries.

## Repeating the test

On a dedicated Windows account, select a mode in Settings, close LiteAI, confirm model residency in Ollama and run `./scripts/measure.ps1 -Warmup 30 -Duration 45` from the repository. Restart after each mode change. Keep focus, power state, chat, viewport and background workload consistent. Record all samples and report median and range for repeated runs. For inference, hold model digest, engine version, hardware, prompt, context, sampler, thread count and loading state constant. Keep application and engine measurements separate. Use the performance issue template to share anonymized results.

Cross-application performance has not yet been benchmarked under identical conditions.