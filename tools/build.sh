#!/usr/bin/env bash
# 准备识别模型与浏览器运行组件，并生成可直接加载的插件目录 dist/。
#
# 前置条件：macOS 或 Linux；已装 curl、unzip、python3、shasum；首次运行需要联网
#           （下载约 88 MB，核对校验值后缓存在 .cache/，之后离线可用）。
# 由开发者手动运行，可从任意目录调用。
set -euo pipefail

usage() {
  cat <<'U'
用法：
  tools/build.sh            下载缺少的文件并生成 dist/
  tools/build.sh -h|--help  显示本说明
生成后在 Chrome 打开 chrome://extensions，开启“开发者模式”，点“加载已解压的扩展程序”，选择 dist/。
U
}
case "${1:-}" in
  -h|--help) usage; exit 0 ;;
  '') ;;
  *) echo "不认识的参数：$1，用 -h 查看用法" >&2; exit 2 ;;
esac

ROOT="$(cd "$(dirname "$0")/.." && pwd)"; CACHE="$ROOT/.cache"; mkdir -p "$CACHE"
NPM=https://cdn.jsdelivr.net/npm/onnxruntime-web@1.23.2
WHEEL_URL=https://files.pythonhosted.org/packages/0e/48/cbaed3981b8d8d51141b9b4779b811f4728e65d952a1e3e2e5e929539183/ddddocr-1.6.1-py3-none-any.whl

ok() { [ -f "$2" ] && echo "$1  $2" | shasum -a 256 -c --status; }
# 先下到临时名，校验通过才改名：中断或被篡改的文件不会进入缓存
fetch() {
  local sha="$1" out="$CACHE/$2" url="$3"
  ok "$sha" "$out" && return 0
  echo "下载 $2"
  curl -fsSL --retry 3 --max-time 300 -o "$out.part" "$url"
  ok "$sha" "$out.part" || { echo "校验失败：$2" >&2; rm -f "$out.part"; return 1; }
  mv "$out.part" "$out"
}
P=()
fetch 69751720f611e37d1ce2fa3c6ebaa80f949014752636c5f8887a63d40feadcc7 ort.wasm.min.mjs "$NPM/dist/ort.wasm.min.mjs" & P+=($!)
fetch 90a557d15c02bac4504d95b67f431d8594635ed2a0a62a7f2cd83d090ff91d3e ort-wasm-simd-threaded.mjs "$NPM/dist/ort-wasm-simd-threaded.mjs" & P+=($!)
fetch 45eaee27761ad883742a8d4b8fce1538d60ce43b51adf1726fafccc59b8c1a15 ort-wasm-simd-threaded.wasm "$NPM/dist/ort-wasm-simd-threaded.wasm" & P+=($!)
fetch c7c70f4ae2d0335440ae8b272eea48c9f6888ecef46785fe2311f0c97a133935 ddddocr.whl "$WHEEL_URL" & P+=($!)
for p in "${P[@]}"; do wait "$p"; done

DIST="$ROOT/dist"; rm -rf "$DIST"; mkdir -p "$DIST/vendor"
cp -R "$ROOT/extension/." "$DIST/"
cp "$CACHE"/ort*.mjs "$CACHE"/ort*.wasm "$DIST/vendor/"
python3 -I "$ROOT/tools/extract_model.py" "$CACHE/ddddocr.whl" "$DIST/vendor"
echo "已生成 ${DIST}（$(du -sh "$DIST" | cut -f1)）"
