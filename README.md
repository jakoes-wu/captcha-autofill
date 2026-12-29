# captcha-autofill

**English** | [简体中文](https://github.com/jakoes-wu/captcha-autofill/blob/main/README.zh-CN.md)

[![Release](https://img.shields.io/github/v/release/jakoes-wu/captcha-autofill)](https://github.com/jakoes-wu/captcha-autofill/releases)
[![CI](https://github.com/jakoes-wu/captcha-autofill/actions/workflows/ci.yml/badge.svg)](https://github.com/jakoes-wu/captcha-autofill/actions/workflows/ci.yml)
[![PyPI](https://img.shields.io/pypi/v/captcha-autofill)](https://pypi.org/project/captcha-autofill/)
![Python](https://img.shields.io/badge/python-3.8%2B-blue)
![Chrome](https://img.shields.io/badge/chrome-116%2B-blue)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](https://github.com/jakoes-wu/captcha-autofill/blob/main/LICENSE)
![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Linux-lightgrey)

A Chrome extension that reads the picture captcha on a login page and fills it in when you click the box.

```sh
pipx install captcha-autofill
captcha-autofill      # puts the extension in ~/captcha-autofill and shows how to load it in Chrome
```

Then turn it on for a login page and click the captcha box: the code is filled in.
Click the picture for a new code and it is read and filled again. You still press "Log in" yourself.

![captcha-autofill demo: turn it on for a site, click the box, refresh the picture](https://raw.githubusercontent.com/jakoes-wu/captcha-autofill/main/docs/assets/demo.gif)

<sub>The site and the account in the demo are made up. The extension's own interface is in Chinese; the labels are translated below.</sub>

- **Stays on your computer.** The recognition model ships with the extension. No picture or text is sent anywhere.
- **Runs only where you turn it on.** It asks for access one site at a time and does nothing elsewhere.
- **Leaves it blank when unsure.** You get a hint to type the code yourself. A confident reading can still be wrong now and then.
- **Never overwrites you.** If you have typed something in the box, it stays.
- **Not tied to one website.** It looks for a small picture next to the input; you can also point it out by hand.

Use it only on systems you are allowed to use.

## How it works

```text
click the box ──▶ find the picture beside it ──▶ read its pixels ──▶ local model ──▶ sure? ──▶ fill in
```

When the first reading is not confident enough, the picture is read a second time with stronger contrast. The code is filled in only if both readings agree. A box without any "captcha" wording is used only when the page also shows a password field, so that search boxes are left alone.

## Prerequisites

- Google Chrome 116 or later on a computer.
- To install with `pipx`: Python 3.8 or later and [pipx](https://pipx.pypa.io/). The zip needs neither.
- To build from source: macOS or Linux with `bash`, `curl`, `python3` and `shasum`.

## Install

### With pipx

```sh
pipx install captcha-autofill
captcha-autofill                 # use --dir FOLDER to put it somewhere else
```

1. Open `chrome://extensions` and turn on **Developer mode** (top right).
2. Click **Load unpacked** and choose `~/captcha-autofill`. Keep the folder: Chrome runs the extension from there.

To update, run `pipx upgrade captcha-autofill`, then `captcha-autofill` again, and click the reload button on the extension in `chrome://extensions`. The sites you turned on are kept as long as the folder stays the same.

### From a release

1. Download `captcha-autofill-<version>.zip` from [Releases](https://github.com/jakoes-wu/captcha-autofill/releases) and unzip it. Keep the folder: Chrome runs the extension from there.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the unzipped `captcha-autofill` folder.

`SHA256SUMS` in the same release lets you check the download with `shasum -a 256 -c SHA256SUMS`.

### From source

```sh
git clone https://github.com/jakoes-wu/captcha-autofill.git
cd captcha-autofill
bash tools/build.sh      # downloads about 88 MB once, checks SHA-256, creates dist/
```

Then load the `dist` folder as in steps 2 and 3 above.

## Quick start

### 1. Turn it on for a site

Open the login page, click the extension icon and choose **在本站启用** ("Turn on for this site").

![The extension popup with the "turn on for this site" button](https://raw.githubusercontent.com/jakoes-wu/captcha-autofill/main/docs/assets/popup.png)

### 2. Allow access

Chrome asks whether the extension may read and change data on that site. Choose **Allow**.

![Chrome's permission prompt for a single site](https://raw.githubusercontent.com/jakoes-wu/captcha-autofill/main/docs/assets/permission.png)

### 3. Click the captcha box

The code appears within a moment. Click the picture for a new one and the box is filled again.

Each address is turned on separately. The same host on another port counts as another site.

## Everyday tasks

| To do this | Choose in the popup |
| ---- | ---- |
| Stop using it on a site | **在本站停用** ("Turn off for this site"); access is given back when no other port of that host is on |
| Fix a wrong or missing match | **找错了？手动指定位置** ("Point it out by hand"), then click the input and the picture |
| Go back to automatic search | **恢复自动查找** ("Search automatically again") |

## What it can and cannot read

| | |
| ---- | ---- |
| Can read | Picture captchas with 4 to 6 digits or English letters |
| Cannot read | Sliders, "click the images" puzzles, SMS codes, arithmetic |
| Cannot access | Pictures from another domain that the browser does not let the page read |

Accuracy depends on the picture. On 100 captchas from one real system (four coloured digits, plain background) all 100 were read correctly. On other sites it has not been measured. Upper and lower case can be confused when letters look alike.

## Supported platforms

| Platform | Status |
| ---- | ---- |
| Chrome 159 on macOS | Used by hand on real login pages |
| Chrome for Testing on macOS and Ubuntu | Automated tests on every change |
| The `captcha-autofill` command | Tested on Ubuntu with Python 3.8 and 3.13 on every change |
| Chrome on Windows, other Chromium browsers | Untested |
| Chrome on phones, Firefox, Safari | Not supported |

## Security notes

- The extension makes no network requests. It loads only files from its own folder. The `captcha-autofill` command only copies files; it does not go online either.
- It does not read what is in password fields, and it does not store or log codes.
- The list of sites you turned on is kept in Chrome's local extension storage.
- The model comes from [ddddocr](https://github.com/sml2h3/ddddocr) and runs on [ONNX Runtime Web](https://github.com/microsoft/onnxruntime), both under the MIT license.

## FAQ

**Nothing happens when I click the box.** Check in the popup that the site is turned on, then reload the page. If it still finds nothing, point out the input and the picture by hand. Console lines starting with `[captcha-autofill]` say why nothing was filled in; some of them show only when the console level includes **Verbose**.

**It says the picture may not be read.** The picture comes from another domain. This version cannot handle that.

**Why is the extension about 26 MB?** The model is 13.6 MB and the engine that runs it is about 12 MB.

## Uninstalling

Click **Remove** in `chrome://extensions`, then delete the folder. If you used pipx, also run `pipx uninstall captcha-autofill`.

## Contributing

See [CONTRIBUTING.md](https://github.com/jakoes-wu/captcha-autofill/blob/main/CONTRIBUTING.md). Run the tests with `npm install`, `bash tools/build.sh` and `npm test`.

## License

[MIT](https://github.com/jakoes-wu/captcha-autofill/blob/main/LICENSE)
