#!/usr/bin/env python3
"""从 ddddocr 安装包取出模型、许可和字符表；由 tools/build.sh 调用。

前置条件：安装包的 sha256 已由 build.sh 核对；只用标准库。
用法：python3 -I tools/extract_model.py <安装包.whl> <输出目录>
"""
import ast, json, pathlib, sys, zipfile

if len(sys.argv) != 3 or sys.argv[1] in ('-h', '--help'):
    print(__doc__); sys.exit(0 if len(sys.argv) > 1 and sys.argv[1] in ('-h', '--help') else 2)
out = pathlib.Path(sys.argv[2])
with zipfile.ZipFile(sys.argv[1]) as z:
    (out / 'model.onnx').write_bytes(z.read('ddddocr/common_old.onnx'))
    (out / 'ddddocr-LICENSE.txt').write_bytes(z.read(next(n for n in z.namelist() if n.endswith('/LICENSE'))))
    # 只解析字面量，不执行安装包里的代码
    tree = ast.parse(z.read('ddddocr/charsets.py').decode())
chars = next(ast.literal_eval(n.value) for n in tree.body
             if isinstance(n, ast.Assign) and n.targets[0].id == 'CHARSET_OLD')
# 模型能认 8210 种字符，插件只用数字和英文字母；只存这 62 个字符在模型输出里的下标
index = {c: i for i, c in enumerate(chars) if len(c) == 1 and c.isascii() and c.isalnum()}
assert len(index) == 62, f'字符表异常：{len(index)}'
(out / 'charset.json').write_text(json.dumps(index))
