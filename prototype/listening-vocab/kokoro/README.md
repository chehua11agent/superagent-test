# Kokoro-82M offline voice

- Model: [onnx-community/Kokoro-82M-v1.0-ONNX](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX), Apache-2.0.
- Runtime: [kokoro-js](https://github.com/hexgrad/kokoro-js) 1.2.1 (Apache-2.0), ONNX Runtime Web WASM.
- Voice: `af_heart`.
- `model.part0..4` are byte chunks of `onnx/model_quantized.onnx` (~89MB) because GitHub rejects single >100MB files; the loader concatenates them in the browser.
- First load ~110MB (model + WASM), then browser-cached/offline. No cloud TTS calls after that.
