#!/usr/bin/env python3
"""生成 README 用的 demo.gif、popup.png 和 GitHub 分享预览图 social-preview.png。

前置条件：macOS（固定用系统 Helvetica 字体）；Python 3 与 Pillow；已运行 npm install 和 tools/build.sh；
          有 Chrome for Testing（见 tests/browser.mjs）。不需要外网。
画面来自真实插件在虚构网站 login.example.com 上的运行结果；浏览器地址栏是画上去的；
授权弹框由浏览器绘制、无法自动截取，用 docs/assets/permission.png（网址已换成示例）。
用法：python3 scripts/make-assets.py
"""
import argparse, pathlib, subprocess, tempfile
from PIL import Image, ImageDraw, ImageFont

argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter).parse_args()
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'docs/assets'
font = lambda size, bold=False: ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', size, index=1 if bold else 0)
W, H, BAR, CAP = 760, 400, 46, 40


def frame(page, caption, overlay=None, pointer=None):
    im = Image.new('RGB', (W, BAR + H + CAP), '#dfe5ee'); d = ImageDraw.Draw(im)
    d.rounded_rectangle((16, 9, W - 66, 37), 14, fill='white'); d.text((32, 16), 'login.example.com', '#3c4043', font(14))
    im.paste(icon, (W - 48, 9), icon); im.paste(page, (0, BAR))
    if overlay:
        x = W - overlay.width - 14
        d.rectangle((x - 1, BAR + 5, x + overlay.width, BAR + 6 + overlay.height), outline='#b8bec8'); im.paste(overlay, (x, BAR + 6))
    d.rectangle((0, BAR + H, W, BAR + H + CAP), fill='#1f2329'); d.text((W / 2, BAR + H + CAP / 2), caption, 'white', font(17), anchor='mm')
    if pointer:
        x, y = pointer
        d.polygon([(x, y), (x, y + 20), (x + 5, y + 15), (x + 9, y + 23), (x + 13, y + 21), (x + 9, y + 14), (x + 15, y + 14)], fill='black', outline='white')
    return im


icon = Image.open(ROOT / 'extension/icons/128.png').convert('RGBA').resize((28, 28), Image.LANCZOS)
with tempfile.TemporaryDirectory() as tmp:
    subprocess.run(['node', str(ROOT / 'scripts/capture-demo.mjs'), tmp], check=True)
    shot = {p.stem: Image.open(p).convert('RGB') for p in pathlib.Path(tmp).glob('*.png')}
permission = Image.open(OUT / 'permission.png').convert('RGB')
page = shot['1-page']
frames = [
    (frame(page, '1. Open the login page and click the extension icon', pointer=(W - 34, 24)), 1800),
    (frame(page, '2. Turn it on for this site', shot['2-popup'], (W - 150, BAR + 100)), 2000),
    (frame(page, '3. Allow access to this site only', permission, (W - 68, BAR + 172)), 2000),
    (frame(page, '4. Click the captcha box', pointer=(290, 300)), 1500),
    (frame(shot['4-filled'], 'The code is filled in', pointer=(290, 300)), 2200),
    (frame(shot['4-filled'], '5. Want another one? Click the image', pointer=(490, 304)), 1500),
    (frame(shot['5-refilled'], 'It is read and filled again', pointer=(490, 304)), 2600),
]
# 所有帧共用一套颜色，避免切换时变色；取样要包含每一帧
sheet = Image.new('RGB', (W, sum(f.height for f, _ in frames)))
for i, (f, _) in enumerate(frames): sheet.paste(f, (0, i * f.height))
palette = sheet.quantize(128, dither=Image.Dither.NONE)
images = [f.quantize(palette=palette, dither=Image.Dither.NONE) for f, _ in frames]
images[0].save(OUT / 'demo.gif', save_all=True, append_images=images[1:], duration=[t for _, t in frames], loop=0, optimize=True)
shot['2-popup'].save(OUT / 'popup.png', optimize=True)

card = Image.new('RGB', (1280, 640), '#1664ff'); d = ImageDraw.Draw(card)
d.text((80, 190), 'captcha-autofill', 'white', font(84, True))
d.text((84, 310), 'Click the captcha box. It fills itself in.', 'white', font(38))
d.text((84, 372), 'Chrome extension. Runs entirely on your computer.', '#cfe0ff', font(30))
big = Image.open(ROOT / 'extension/icons/128.png').convert('RGBA'); d.rounded_rectangle((1012, 80, 1172, 240), 36, fill='white'); card.paste(big, (1028, 96), big)
card.save(OUT / 'social-preview.png', optimize=True)
print(*(f'{p.name} {p.stat().st_size // 1024} KB' for p in sorted(OUT.glob('*'))), sep='\n')
