# captcha-autofill（验证码自动填写）

[English](README.md) | **简体中文**

[![Release](https://img.shields.io/github/v/release/jakoes-wu/captcha-autofill)](https://github.com/jakoes-wu/captcha-autofill/releases)
[![CI](https://github.com/jakoes-wu/captcha-autofill/actions/workflows/ci.yml/badge.svg)](https://github.com/jakoes-wu/captcha-autofill/actions/workflows/ci.yml)
[![PyPI](https://img.shields.io/pypi/v/captcha-autofill)](https://pypi.org/project/captcha-autofill/)
![Python](https://img.shields.io/badge/python-3.8%2B-blue)
![Chrome](https://img.shields.io/badge/chrome-116%2B-blue)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)
![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Linux-lightgrey)

一款 Chrome 插件：点一下登录页的验证码输入框，它就认出旁边的图片验证码并填进去。

```sh
pipx install captcha-autofill
captcha-autofill      # 把插件放到 ~/captcha-autofill，并提示怎样在 Chrome 里加载
```

然后在登录页上启用，点一下验证码输入框，验证码就填好了。
点图片换一张，会重新识别并填入。“登录”仍由您自己点。

![captcha-autofill 演示：在网站上启用、点输入框、换一张图](https://raw.githubusercontent.com/jakoes-wu/captcha-autofill/main/docs/assets/demo.gif)

<sub>演示中的网站和账号均为虚构。</sub>

- **不离开您的电脑**：识别模型随插件附带，图片和文字都不会发到任何地方。
- **只在您启用的网站运行**：每次只申请一个网站的权限，其它网站上什么都不做。
- **拿不准就留空**：提示您手动输入。有把握的结果偶尔也可能认错。
- **不覆盖您输入的内容**：框里已有您输入的内容时，保持不变。
- **不绑定某个网站**：在输入框旁边找小图片，也可以手动指定。

请只用于您有权使用的系统。

## 工作原理

```text
点输入框 ──▶ 找旁边的图片 ──▶ 读取像素 ──▶ 本地模型识别 ──▶ 有把握？ ──▶ 填入
```

第一次识别把握不够时，会加强对比度再识别一次，两次一致才填。输入框没有“验证码”字样时，页面上还要有密码框才会处理，以免误填搜索框。

## 准备工作

- 电脑上的 Google Chrome 116 或更高版本。
- 用 `pipx` 安装时：Python 3.8 或更高版本，以及 [pipx](https://pipx.pypa.io/)。下载 zip 则都不需要。
- 从源码构建时：macOS 或 Linux，有 `bash`、`curl`、`python3` 和 `shasum`。

## 安装

### 用 pipx 安装

```sh
pipx install captcha-autofill
captcha-autofill                 # 想放到别处就加 --dir 文件夹
```

1. 打开 `chrome://extensions`，打开右上角的**开发者模式**。
2. 点**加载已解压的扩展程序**，选择 `~/captcha-autofill`。文件夹要保留，Chrome 直接从那里运行插件。

更新时运行 `pipx upgrade captcha-autofill`，再运行一次 `captcha-autofill`，然后在 `chrome://extensions` 点插件的刷新按钮。只要文件夹位置不变，已启用的网站都会保留。

### 下载发布包

1. 从 [Releases](https://github.com/jakoes-wu/captcha-autofill/releases) 下载 `captcha-autofill-<版本>.zip` 并解压。文件夹要保留，Chrome 直接从那里运行插件。
2. 打开 `chrome://extensions`，打开右上角的**开发者模式**。
3. 点**加载已解压的扩展程序**，选择解压出的 `captcha-autofill` 文件夹。

同一个发布页附有 `SHA256SUMS`，可用 `shasum -a 256 -c SHA256SUMS` 核对下载的文件。

### 从源码构建

```sh
git clone https://github.com/jakoes-wu/captcha-autofill.git
cd captcha-autofill
bash tools/build.sh      # 首次下载约 88 MB，核对 SHA-256，生成 dist/
```

然后按上面第 2、3 步加载 `dist` 文件夹。

## 快速上手

### 1. 在网站上启用

打开登录页，点插件图标，选**在本站启用**。

![插件小窗，带“在本站启用”按钮](https://raw.githubusercontent.com/jakoes-wu/captcha-autofill/main/docs/assets/popup.png)

### 2. 允许访问

Chrome 会询问是否允许插件读取和更改该网站的数据，选 **Allow（允许）**。

![Chrome 针对单个网站的授权弹框](https://raw.githubusercontent.com/jakoes-wu/captcha-autofill/main/docs/assets/permission.png)

### 3. 点验证码输入框

验证码很快就会填好。点图片换一张，会重新填入。

每个网址单独启用；同一主机的不同端口算不同网站。

## 日常操作

| 想做什么 | 在插件小窗里选 |
| ---- | ---- |
| 不再用于某个网站 | **在本站停用**；该主机没有其它端口在用时，权限一并收回 |
| 找错或没找到 | **找错了？手动指定位置**，然后依次点输入框和图片 |
| 改回自动查找 | **恢复自动查找** |

## 能认什么、不能认什么

| | |
| ---- | ---- |
| 能认 | 4～6 位数字或英文字母的图片验证码 |
| 不能认 | 滑块、点选图片、短信验证码、算式 |
| 读不到 | 来自其它域名、浏览器不允许页面读取的图片 |

准确率取决于图片。某个真实系统的 100 张验证码（四位彩色数字、干净背景）全部认对；其它网站没有测过。字母大小写形状相近时可能认混。

## 支持的平台

| 平台 | 状态 |
| ---- | ---- |
| macOS 上的 Chrome 159 | 在真实登录页上手工使用过 |
| macOS 与 Ubuntu 上的 Chrome for Testing | 每次改动都跑自动测试 |
| `captcha-autofill` 命令 | 每次改动都在 Ubuntu 上用 Python 3.8 和 3.13 测试 |
| Windows 上的 Chrome、其它 Chromium 浏览器 | 未测试 |
| 手机版 Chrome、Firefox、Safari | 不支持 |

## 安全说明

- 插件不发起网络请求，只加载自己文件夹里的文件。`captcha-autofill` 命令只复制文件，同样不联网。
- 不读取密码框里的内容，不保存、不记录验证码。
- 您启用的网站名单存在 Chrome 的本地插件存储里。
- 模型来自 [ddddocr](https://github.com/sml2h3/ddddocr)，由 [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) 运行，两者均为 MIT 许可。

## 常见问题

**点了输入框没反应。** 先在插件小窗里确认本站已启用，再刷新页面。还是找不到时，手动指定输入框和图片。控制台里以 `[captcha-autofill]` 开头的行会写明没填的原因，其中一部分要把控制台级别调到包含 **Verbose（详细）** 才显示。

**提示图片不允许读取。** 图片来自另一个域名，当前版本处理不了。

**插件为什么有约 26 MB？** 模型 13.6 MB，运行模型的组件约 12 MB。

## 卸载

在 `chrome://extensions` 点**移除**，再删掉文件夹。用 pipx 安装的，再运行 `pipx uninstall captcha-autofill`。

## 参与贡献

见 [CONTRIBUTING.md](CONTRIBUTING.md)。运行测试：`npm install`、`bash tools/build.sh`、`npm test`。

## 许可证

[MIT](LICENSE)
