# Contributing

## Ground rules

- Never fill in an uncertain result and never submit a form: a wrong code can
  cost the user a login attempt.
- No network requests from the extension, and no captcha text in logs.
- `recognize.js` and `tools/bench.py` must preprocess pictures the same way.
- No real addresses, accounts or captcha samples in the repository. Samples
  belong in `samples/`, which is ignored by Git.
- `README.md` uses absolute links only. Change `README.md` and
  `README.zh-CN.md` together, and add an entry to `CHANGELOG.md`.

## Development

```sh
npm install
bash tools/build.sh                # creates dist/
npm test                           # needs Chrome for Testing; set CHROME to its path
bash scripts/check_public.sh       # private address scan
python3 scripts/make-assets.py     # redraw the README pictures (macOS, Pillow)
```

Branded Chrome refuses to load extensions from the command line, so the tests
need Chrome for Testing: `npx @puppeteer/browsers install chrome@stable`.

## Releasing

1. Bump `version` in `extension/manifest.json` (the Python package reads it from
   there) and `package.json`, and move the
   `Unreleased` notes in `CHANGELOG.md` under the new version.
2. When CI on `main` passes, run `gh release create vX.Y.Z --notes-file ...`
   with your own credentials.
3. The `Release assets` workflow uploads the zip and `SHA256SUMS`. It fails if
   the manifest version does not match the tag.
4. The `Publish to PyPI` workflow publishes the package through Trusted
   Publishing (environment `pypi`).

## 中文说明

- 拿不准的结果不填，永远不自动提交登录；插件不联网，日志不写验证码。
- 真实网址、账号、验证码样本不进仓库；样本放 `samples/`（Git 已忽略）。
- `README.md` 只用绝对链接，中英两份一起改，并在 `CHANGELOG.md` 记一条。
- 提交前运行上面的测试和 `scripts/check_public.sh`。
