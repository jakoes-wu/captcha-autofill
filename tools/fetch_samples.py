#!/usr/bin/env python3
"""从验证码接口收集样本图片，供识别准确率测试用。

前置条件：能访问目标系统（内网系统需先连 VPN）；只用标准库。
样本可能来自非公开系统，保存在 samples/（已被 .gitignore 排除，不入库）。

用法：
  python3 tools/fetch_samples.py <接口地址> <输出目录> [-n 张数]
示例：
  python3 tools/fetch_samples.py http://203.0.113.10/api/captcha samples/demo -n 100
"""
import argparse, base64, json, pathlib, time, urllib.request

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument('url', help='返回 {data:{image:"data:image/png;base64,..."}} 的接口')
ap.add_argument('out', type=pathlib.Path)
ap.add_argument('-n', type=int, default=100)
a = ap.parse_args()
a.out.mkdir(parents=True, exist_ok=True)
# 内网地址必须绕开本机代理，否则代理会返回 502
op = urllib.request.build_opener(urllib.request.ProxyHandler({}))
for i in range(a.n):
    image = json.load(op.open(a.url, timeout=15))['data']['image']
    (a.out / f'{i:03d}.png').write_bytes(base64.b64decode(image.split(',', 1)[1]))
    time.sleep(0.2)  # 共用环境，放慢节奏，避免压到同事
print(f'已保存 {a.n} 张到 {a.out}')
