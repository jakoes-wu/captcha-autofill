// 图片像素 → 验证码文字。纯计算，不碰浏览器接口；模型推理由调用方以 run 传入。
// 预处理必须与 tools/bench.py 保持一致，否则那里测出的准确率不再适用。

const MODEL_HEIGHT = 64; // 模型只接受 64 像素高的灰度图
const SURE = 0.9;        // 达到此把握直接采用，不再识别第二遍
const MIN_CONFIDENCE = 0.6;

function toGray(rgba) {
  const out = new Float32Array(rgba.length / 4);
  for (let i = 0; i < out.length; i++) {
    out[i] = (rgba[i * 4] * 19595 + rgba[i * 4 + 1] * 38470 + rgba[i * 4 + 2] * 7471 + 32768) >> 16;
  }
  return out;
}

// 以左上角为背景色，取每个像素与背景的差异，再按附近几列的最深处拉满对比度。
// 目的：同一张图里颜色极浅的字也能看清。
function toContrast(rgba, w, h) {
  const diff = new Float32Array(w * h);
  const colMax = new Float32Array(w);
  for (let i = 0; i < w * h; i++) {
    for (let c = 0; c < 3; c++) diff[i] = Math.max(diff[i], Math.abs(rgba[i * 4 + c] - rgba[c]));
    colMax[i % w] = Math.max(colMax[i % w], diff[i]);
  }
  const near = colMax.map((_, x) => Math.max(12, ...colMax.subarray(Math.max(0, x - 8), x + 9)));
  return diff.map((d, i) => Math.trunc(Math.min(255, Math.max(0, 255 - (d * 255) / near[i % w]))));
}

function lanczos(x) {
  if (x === 0) return 1;
  if (Math.abs(x) >= 3) return 0;
  const p = Math.PI * x;
  return (3 * Math.sin(p) * Math.sin(p / 3)) / (p * p);
}

// 沿一个方向缩放。at(line, pos) 读原值，put(line, pos, value) 写结果。
function resizeAxis(lines, from, to, at, put) {
  const scale = from / to;
  const filter = Math.max(scale, 1);
  for (let x = 0; x < to; x++) {
    const center = (x + 0.5) * scale;
    const lo = Math.max(0, Math.trunc(center - 3 * filter + 0.5));
    const hi = Math.min(from, Math.trunc(center + 3 * filter + 0.5));
    const weights = [];
    let sum = 0;
    for (let i = lo; i < hi; i++) { const v = lanczos((i + 0.5 - center) / filter); weights.push(v); sum += v; }
    for (let line = 0; line < lines; line++) {
      let v = 0;
      for (let i = lo; i < hi; i++) v += at(line, i) * weights[i - lo];
      put(line, x, Math.min(255, Math.max(0, Math.round(v / sum))));
    }
  }
}

function toModelInput(gray, w, h) {
  const width = Math.max(1, Math.trunc((w * MODEL_HEIGHT) / h));
  const mid = new Float32Array(width * h);
  resizeAxis(h, w, width, (y, x) => gray[y * w + x], (y, x, v) => { mid[y * width + x] = v; });
  const out = new Float32Array(width * MODEL_HEIGHT);
  resizeAxis(width, h, MODEL_HEIGHT, (x, y) => mid[y * width + x], (x, y, v) => { out[y * width + x] = v / 255; });
  return { data: out, width };
}

// 模型逐列给出“这里是哪个字”，0 号表示空白。只在数字和英文字母里取最大，
// 合并连续重复后得到文字；把握取所有列里最低的一个，一处拿不准就算整张拿不准。
function decode({ data, classes }, charset) {
  const entries = [['', 0], ...Object.entries(charset)];
  let text = '';
  let confidence = 1;
  let prev = 0;
  for (let base = 0; base < data.length; base += classes) {
    let best = 0;
    for (let k = 1; k < entries.length; k++) {
      if (data[base + entries[k][1]] > data[base + entries[best][1]]) best = k;
    }
    const top = data[base + entries[best][1]];
    let sum = 0;
    for (const [, i] of entries) sum += Math.exp(data[base + i] - top);
    confidence = Math.min(confidence, 1 / sum);
    if (best && best !== prev) text += entries[best][0];
    prev = best;
  }
  return { text, confidence };
}

/**
 * 识别一张图。run({data, width}) 返回 {data, classes}（按列排开的模型输出）。
 * 成功返回 {ok:true, text, confidence}；拿不准返回 {ok:false, reason:'low_confidence'}，
 * 此时调用方不得填写，填错会消耗用户的登录次数。
 */
export async function recognize({ rgba, width, height }, charset, run) {
  const read = async (gray) => decode(await run(toModelInput(gray, width, height)), charset);
  let result = await read(toGray(rgba));
  if (result.confidence < SURE) {
    const second = await read(toContrast(rgba, width, height));
    if (second.text.toLowerCase() !== result.text.toLowerCase()) return { ok: false, reason: 'low_confidence' };
    if (second.confidence > result.confidence) result = second;
  }
  const isPlausible = result.text.length >= 4 && result.text.length <= 6 && result.confidence >= MIN_CONFIDENCE;
  return isPlausible ? { ok: true, ...result } : { ok: false, reason: 'low_confidence' };
}
