/* Kokoro-82M 离线语音加载器：模型分片从同目录 kokoro/ 读取，首次约 110MB，浏览器缓存后离线可用。 */
(function () {
  'use strict';
  if (window.KokoroVoice) return;
  const LOCAL_BASE = 'kokoro/';
  const CDN_BASE = 'https://cdn.jsdelivr.net/gh/chehua11agent/superagent-test@agent/listening-vocab-cet4-ec44d9c39150/prototype/listening-vocab/kokoro/';
  const BASE = LOCAL_BASE;
  const MODEL_BASE = (location.hostname === '127.0.0.1' || location.hostname === 'localhost' || location.protocol === 'file:') ? LOCAL_BASE : CDN_BASE;
  const MODEL_ID = 'onnx-community/Kokoro-82M-v1.0-ONNX';
  const PARTS = 7;
  let tts = null;
  let loading = null;
  let ready = false;

  async function load(onProgress) {
    if (ready && tts) return tts;
    if (loading) return loading;
    loading = (async () => {
      const localWeb = new URL('kokoro/kokoro.web.js', window.location.href).href;
      const cdnWeb = 'https://cdn.jsdelivr.net/gh/chehua11agent/superagent-test@b0ead24e83c4ea7aa58a56c2fd63036027133453/prototype/listening-vocab/kokoro/kokoro.web.js';
      let mod;
      try { mod = await import(localWeb); } catch (error) { mod = await import(cdnWeb); }
      const { KokoroTTS, env } = mod;
      env.wasmPaths = new URL((MODEL_BASE === LOCAL_BASE ? LOCAL_BASE : CDN_BASE) + 'ort/', window.location.href).href;
      env.allowLocalModels = false;
      env.allowRemoteModels = true;
      const originalFetch = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        const url = typeof input === 'string' ? input : (input && input.url) || '';
        const marker = `https://huggingface.co/${MODEL_ID}/resolve/main/`;
        if (!url.startsWith(marker)) return originalFetch(input, init);
        const rel = url.slice(marker.length);
        if (rel === 'onnx/model_quantized.onnx') {
          const buffers = [];
          for (let i = 0; i < PARTS; i += 1) {
            if (onProgress) onProgress({ status: 'download', file: `model.chunk${i}`, progress: (i / PARTS) * 100 });
            const response = await originalFetch(`${MODEL_BASE}model.chunk${i}`, init);
            if (!response.ok) throw new Error(`模型分片 ${i} 读取失败`);
            buffers.push(await response.arrayBuffer());
          }
          if (onProgress) onProgress({ status: 'ready', progress: 100 });
          return new Response(new Blob(buffers, { type: 'application/octet-stream' }), { status: 200, headers: { 'content-type': 'application/octet-stream' } });
        }
        return originalFetch(BASE + rel, init);
      };
      tts = await KokoroTTS.from_pretrained(MODEL_ID, { dtype: 'q8', device: 'wasm', progress_callback: onProgress });
      ready = true;
      return tts;
    })();
    try {
      return await loading;
    } catch (error) {
      loading = null;
      throw error;
    }
  }

  async function speak(text, rate = 1) {
    const model = await load();
    const audio = await model.generate(String(text), { voice: 'af_heart', speed: Math.max(0.5, Math.min(1.5, rate)) });
    if (audio && typeof audio.toBlob === 'function') return URL.createObjectURL(audio.toBlob());
    if (audio && typeof audio.toWav === 'function') return URL.createObjectURL(new Blob([audio.toWav()], { type: 'audio/wav' }));
    throw new Error('Kokoro 没有返回音频');
  }

  window.KokoroVoice = { load, speak, isReady: () => ready };
})();
