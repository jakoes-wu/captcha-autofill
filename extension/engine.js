// 加载模型并提供识别入口。只能在插件自己的页面里用（后台脚本不支持运行组件所需的动态加载）。
import * as ort from './vendor/ort.wasm.min.mjs';
import { recognize } from './recognize.js';

let loading = null;

function load() {
  loading ??= (async () => {
    ort.env.wasm.wasmPaths = chrome.runtime.getURL('vendor/');
    ort.env.wasm.numThreads = 1; // 多线程要求页面跨源隔离，插件页不具备；单线程已够快
    ort.env.logLevel = 'error';  // 模型声明的输出形状与实际不符，每次推理都会刷一条无害警告
    const charset = await (await fetch('vendor/charset.json')).json();
    const session = await ort.InferenceSession.create('vendor/model.onnx', { executionProviders: ['wasm'], logSeverityLevel: 3 });
    return { charset, session };
  })().catch((e) => { loading = null; throw e; }); // 失败不缓存，下次点击可重试
  return loading;
}

export async function recognizeImage(image) {
  let model;
  try {
    model = await load();
  } catch (e) {
    console.error('[captcha-autofill] 模型加载失败', e);
    return { ok: false, reason: 'model_load_failed' };
  }
  return recognize(image, model.charset, async ({ data, width }) => {
    const input = new ort.Tensor('float32', data, [1, 1, 64, width]);
    const output = Object.values(await model.session.run({ [model.session.inputNames[0]]: input }))[0];
    return { data: output.data, classes: output.dims.at(-1) };
  });
}
