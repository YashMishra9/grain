import * as ort from "onnxruntime-web/wasm";
import binary from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
ort.env.wasm.wasmPaths = { wasm: new URL(binary, self.location.href).href };
ort.env.wasm.numThreads = 1;
let net;
self.onmessage = async ({ data: { pixels, w, h, url } }) => {
  try {
    net ??= await ort.InferenceSession.create(url, {
      executionProviders: ["wasm"],
    });
    const n = w * h,
      input = new Float32Array(3 * n),
      alpha = new Float32Array(n);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n; i++) {
        const j = pass ? i + w - 1 - 2 * (i % w) : i;
        for (let c = 0; c < 3; c++)
          input[i + n * c] = pixels[4 * j + c] / 127.5 - 1;
      }
      const result = await net.run({
        [net.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, h, w]),
      });
      const out = result[net.outputNames[0]].data;
      for (let i = 0; i < n; i++)
        alpha[pass ? i + w - 1 - 2 * (i % w) : i] += out[i] * 0.5;
    }
    self.postMessage({ alpha }, [alpha.buffer]);
  } catch (e) {
    self.postMessage({ error: String(e) });
  }
};
