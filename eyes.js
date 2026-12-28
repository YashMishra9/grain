let model,
  queue = Promise.resolve();
const targets = new WeakMap();
async function init() {
  const base = new URL("./face/", document.baseURI);
  if (!window.FaceDetection)
    await new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = new URL("face_detection.js", base);
      s.onload = resolve;
      s.onerror = reject;
      document.head.append(s);
    });
  const detector = new window.FaceDetection({
    locateFile: (f) => new URL(f, base).href,
  });
  detector.setOptions({ model: "short", minDetectionConfidence: 0.45 });
  return detector;
}
export function locate(img) {
  if (targets.has(img)) return Promise.resolve();
  queue = queue
    .then(async () => {
      const detector = await (model ??= init());
      const src = document.createElement("canvas"),
        scale = Math.min(1, 800 / Math.max(img.width, img.height));
      src.width = Math.max(1, Math.round(img.width * scale));
      src.height = Math.max(1, Math.round(img.height * scale));
      src.getContext("2d").drawImage(img, 0, 0, src.width, src.height);
      detector.onResults(({ detections }) => {
        const face = detections?.sort(
          (a, b) => b.boundingBox.width - a.boundingBox.width,
        )[0];
        if (!face) return;
        const [a, b] = face.landmarks;
        const fit = Math.min(1 / img.width, 16 / 9 / img.height);
        const span =
          Math.hypot((a.x - b.x) * img.width, (a.y - b.y) * img.height) * fit;
        if (span > 0.015)
          targets.set(img, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, span });
      });
      await detector.send({ image: src });
    })
    .catch(() => {
      model = null;
    });
  return queue;
}
export function target(img) {
  return targets.get(img) ?? { x: 0.5, y: 0.38, span: 0.215 };
}
