# Security Policy

## Supported versions

Only the latest release receives security fixes.

## Reporting a vulnerability

Please report vulnerabilities privately through
[GitHub Security Advisories](https://github.com/jakoes-wu/captcha-autofill/security/advisories/new)
instead of opening a public issue. Include the version, your platform and the
steps to reproduce.

## Scope notes

- The extension requests access to one host at a time, when you turn it on.
- It makes no network requests; the model and its runtime are bundled.
- `tools/build.sh` downloads them from PyPI and jsDelivr and refuses files whose
  SHA-256 does not match the values in the script.
