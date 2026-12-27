# Security policy

The latest Windows beta is the focus of fixes. Earlier builds are retained for historical comparison. There is no guaranteed response schedule.

## Reporting a vulnerability

Use **Security → Report a vulnerability** on GitHub if enabled. If unavailable, request a private reporting channel from the maintainer without disclosing the issue publicly. Include the version, affected component, impact and minimal safe reproduction using synthetic data. Do not include real credentials, user files or personal identifying information.

## Trust boundaries

- Verify downloads against trusted release checksums. These Windows installers are unsigned. Keep platform protections enabled.
- Treat local services, documents and AI output as untrusted. Verify the process serving loopback port 11434. Review suggested code and external links before use.
- Use trusted PDFs only. Extraction currently runs in process and compressed inputs can consume significant memory.
- Saved conversations and exports are unencrypted. Windows Credential Manager protects saved provider keys within the Windows account. See [privacy](PRIVACY.md) for retention and network behavior.
- Use a disposable account for automation that opens a WebView debugging endpoint. Never use a personal profile for integration fixtures.