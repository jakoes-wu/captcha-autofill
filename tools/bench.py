#!/usr/bin/env python3
"""比较两种本地模型在真实样本与合成样本上的整张识别正确率。

前置条件：python3 已装 onnxruntime、numpy、Pillow；samples/_model/x 下有解开的 ddddocr 包；
          samples/real/ 下有 000.png… 和按顺序排列的人工答案 labels.txt。
用法：
  python3 tools/bench.py        # 跑全部组合，约几十秒
  python3 tools/bench.py -h     # 看本说明
注意：合成样本只用来看“变难之后会掉多少”，不代表真实网站的准确率。
"""
import argparse, ast, pathlib, random, time
import numpy as np, onnxruntime as ort
from PIL import Image, ImageDraw, ImageFont

argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter).parse_args()
ROOT = pathlib.Path(__file__).resolve().parent.parent / 'samples'
PKG = ROOT / '_model/x/ddddocr'
ALNUM = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
# 只解析字面量取字符表，不执行下载来的代码
CHARS = {n.targets[0].id: ast.literal_eval(n.value) for n in ast.parse((PKG / 'charsets.py').read_text()).body
         if isinstance(n, ast.Assign) and n.targets[0].id.startswith('CHARSET_')}


def normalized(im):
    """按与背景色的差异转灰度；逐列拉满对比度，使极浅色数字也清楚。"""
    a = np.array(im.convert('RGB')).astype(float)
    d = np.abs(a - a[0, 0]).max(2)
    col = d.max(0)
    # 取附近几列的最大值，避免把数字内部较淡的列单独放大
    near = np.array([col[max(0, i - 8):i + 9].max() for i in range(len(col))])
    return Image.fromarray((255 - d * 255 / np.maximum(near, 12)).clip(0, 255).astype('uint8'))


class Model:
    def __init__(self, file, charset):
        opt = ort.SessionOptions(); opt.intra_op_num_threads = 4; opt.log_severity_level = 3
        self.s = ort.InferenceSession(str(PKG / file), opt, providers=['CPUExecutionProvider'])
        self.chars = CHARS[charset]

    def read(self, im, allowed):
        im = im.convert('L')
        x = np.array(im.resize((int(im.width * 64 / im.height), 64), Image.LANCZOS), np.float32)[None, None] / 255
        out = self.s.run(None, {self.s.get_inputs()[0].name: x})[0]
        out = out.reshape(-1, out.shape[-1])            # 序列长 × 字符数
        ids = [0] + [i for i, c in enumerate(self.chars) if len(c) == 1 and c in allowed]
        p = out[:, ids]; p = np.exp(p - p.max(1, keepdims=True)); p /= p.sum(1, keepdims=True)
        best = p.argmax(1); text = ''; conf = 1.0; prev = 0
        for t, k in enumerate(best):                    # CTC 解码：去掉重复和空白
            if k and k != prev: text += self.chars[ids[k]]
            conf = min(conf, float(p[t, k])); prev = k
        return text, conf


def synth(n, hard, seed):
    rnd = random.Random(seed); chars = '23456789abcdefghjkmnpqrstuvwxyABCDEFGHJKLMNPQRSTUVWXY'
    fonts = [f for f in ('Arial.ttf', 'Verdana.ttf', 'Georgia.ttf', 'Courier New Bold.ttf')
             if pathlib.Path('/System/Library/Fonts/Supplemental', f).exists()]
    for _ in range(n):
        text = ''.join(rnd.choice(chars) for _ in range(4)); im = Image.new('RGB', (120, 40), (rnd.randint(225, 255),) * 3)
        for k, ch in enumerate(text):
            f = ImageFont.truetype('/System/Library/Fonts/Supplemental/' + rnd.choice(fonts), rnd.randint(24, 30))
            t = Image.new('L', (40, 40)); ImageDraw.Draw(t).text((8, 2), ch, 255, f)
            t = t.rotate(rnd.uniform(-1, 1) * (25 if hard else 10), Image.BICUBIC)
            im.paste(tuple(rnd.randint(0, 150) for _ in 'rgb'), (k * (24 if hard else 27) + 2, rnd.randint(-2, 3)), t)
        d = ImageDraw.Draw(im)
        for _ in range(5 if hard else 1):
            d.line([(rnd.randint(0, 120), rnd.randint(0, 40)) for _ in '12'], tuple(rnd.randint(60, 200) for _ in 'rgb'), 1)
        for _ in range(150 if hard else 30):
            d.point((rnd.randrange(120), rnd.randrange(40)), tuple(rnd.randint(0, 220) for _ in 'rgb'))
        yield text, im


labels = (ROOT / 'real/labels.txt').read_text().split()
sets = [('真实', '0123456789', [(l, Image.open(ROOT / f'real/{i:03d}.png')) for i, l in enumerate(labels)]),
        ('合成-轻度干扰', ALNUM, list(synth(100, False, 1))), ('合成-重度干扰', ALNUM, list(synth(100, True, 2)))]
for file, cs in (('common_old.onnx', 'CHARSET_OLD'), ('common.onnx', 'CHARSET_BETA')):
    m = Model(file, cs)
    for name, allowed, data in sets:
        for pre, fn in (('原图', lambda i: i), ('拉对比度', normalized)):
            t0 = time.time(); r = [(l.lower(), *m.read(fn(i), allowed)) for l, i in data]; ms = (time.time() - t0) * 1000 / len(r)
            ok = [c for l, g, c in r if g.lower() == l]; bad = [(l, g, round(c, 2)) for l, g, c in r if g.lower() != l]
            sure = [x for x in r if x[2] >= .9 and len(x[1]) == 4]; wrong = sum(l != g.lower() for l, g, _ in sure)
            print(f'{file:16}{name} {pre}: 全对 {len(ok)}/{len(r)}（不分大小写） 把握≥0.9 的 {len(sure)} 张里错 {wrong}  {ms:.0f}ms/张  错例 {bad[:4]}', flush=True)
