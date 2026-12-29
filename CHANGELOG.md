# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.2.0] - 2026-12-29

### Added

- `pipx install captcha-autofill`: the `captcha-autofill` command puts the
  extension in `~/captcha-autofill` and updates it in place after an upgrade.
- The extension's details page in Chrome links to this repository.

## [0.1.0] - 2026-12-29

### Added

- Read picture captchas (4 to 6 digits or letters) and fill them in when the
  box is clicked, and again when the picture changes. Recognition is local.
- Turn the extension on or off per site; point out the input and the picture
  by hand when the automatic search is wrong.
- Leave the box blank and show a hint when the result is uncertain.

[Unreleased]: https://github.com/jakoes-wu/captcha-autofill/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/jakoes-wu/captcha-autofill/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/jakoes-wu/captcha-autofill/releases/tag/v0.1.0
