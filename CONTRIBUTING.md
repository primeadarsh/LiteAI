# Contributing to LiteAI

A small test case, a reproducible hardware report or a documentation correction is welcome. Read the [community guidelines](CODE_OF_CONDUCT.md) and use [private reporting](SECURITY.md) for vulnerabilities.

1. Search [open issues](https://github.com/primeadarsh/LiteAI/issues). For larger changes, describe the user problem and discuss the approach before implementation.
2. Fork the repository and branch from main. Follow the [Windows build guide](docs/guide.md#building). Use synthetic prompts and a disposable Windows account when testing persistence.
3. Keep changes focused. Cover the failure with a regression test and describe expected and actual behavior. For a UI change include a redacted screenshot, keyboard path and smallest tested size. For resource changes follow the [benchmark method](docs/benchmarks/README.md).
4. Run the Windows checks. In your pull request record commands, results and anything you could not verify. Explain new dependencies, network requests and storage changes. Include applicable notices. Submit only work you can share under the project license.

Never commit credentials, local prompts, model weights, user profiles or diagnostics containing personal data. No hardware information is submitted automatically by the issue templates.

## Maintainer checklist

Keep package.json, both lockfiles, Cargo.toml, tauri.conf.json, the numeric WiX version and About label in sync. Update the changelog, verify installer provenance, scan for local paths, test upgrade and removal on a clean profile and check every asset hash. Tagging a commit builds CI artifacts only. Signing and publication are separate steps.