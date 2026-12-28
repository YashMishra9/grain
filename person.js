let loaded;
async function model() {
  const base = new URL("./person/", document.baseURI);
  if (!window.SelfieSegmentation)
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = new URL("selfie_segmentation.js", base);
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
  const net = new window.SelfieSegmentation({
    locateFile: (name) => new URL(name, base).href,
  });
  net.setOptions({ modelSelection: 0 });
  return net;
}
async function fallback(image) {
  try {
    const net = await (loaded ??= model());
    const cut = document.createElement("canvas");
    cut.width = image.width;
    cut.height = image.height;
    const p = cut.getContext("2d");
    const small = document.createElement("canvas"),
      scale = Math.min(1, 1024 / Math.max(image.width, image.height));
    small.width = Math.max(1, Math.round(image.width * scale));
    small.height = Math.max(1, Math.round(image.height * scale));
    small.getContext("2d").drawImage(image, 0, 0, small.width, small.height);
    let done = false;
    net.onResults(({ segmentationMask }) => {
      p.drawImage(segmentationMask, 0, 0, cut.width, cut.height);
      const mask = p.getImageData(0, 0, cut.width, cut.height);
      let visible = 0;
      for (let i = 3; i < mask.data.length; i += 4) {
        const a = Math.min(1, Math.max(0, (mask.data[i] - 139) / 67));
        mask.data[i] = 255 * a * a * (3 - 2 * a);
        if (a > 0.5) visible++;
      }
      if (visible < cut.width * cut.height * 0.001) return;
      p.putImageData(mask, 0, 0);
      p.globalCompositeOperation = "source-in";
      p.drawImage(image, 0, 0);
      done = true;
    });
    await net.send({ image: small });
    if (!done) throw Error();
    const black = document.createElement("canvas");
    black.width = cut.width;
    black.height = cut.height;
    const ctx = black.getContext("2d");
    ctx.fillRect(0, 0, black.width, black.height);
    ctx.drawImage(cut, 0, 0);
    return { cut, black };
  } catch (err) {
    loaded = null;
    throw err;
  }
}
export function savePNG(cut) {
  cut.toBlob((blob) => {
    const a = document.createElement("a");
    a.download = "Grain-person.png";
    a.href = URL.createObjectURL(blob);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  });
}

let worker;
export async function isolate(image) {
  try {
    const scale = Math.min(
      416 / Math.min(image.width, image.height),
      1024 / Math.max(image.width, image.height),
    );
    const canvas = document.createElement("canvas");
    const w = (canvas.width = Math.max(
      32,
      32 * Math.round((image.width * scale) / 32),
    ));
    const h = (canvas.height = Math.max(
      32,
      32 * Math.round((image.height * scale) / 32),
    ));
    const p = canvas.getContext("2d");
    p.drawImage(image, 0, 0, w, h);
    const pixels = p.getImageData(0, 0, w, h).data;
    const alpha = await new Promise((resolve, reject) => {
      worker ??= new Worker(new URL("./matte.js", import.meta.url), {
        type: "module",
      });
      worker.onmessage = ({ data }) =>
        data.error ? reject(Error(data.error)) : resolve(data.alpha);
      worker.onerror = reject;
      worker.postMessage(
        { pixels, w, h, url: new URL("./modnet.onnx", document.baseURI).href },
        [pixels.buffer],
      );
    });
    const mask = p.createImageData(w, h);
    let count = 0,
      left = w,
      right = 0,
      top = h,
      bottom = 0;
    for (let i = 0; i < alpha.length; i++) {
      let a = alpha[i];
      if (a > 0.08 && a < 0.6) {
        let core = false;
        for (
          let y = Math.max(0, Math.floor(i / w) - 4);
          !core && y <= Math.min(h - 1, Math.floor(i / w) + 4);
          y++
        )
          for (
            let x = Math.max(0, (i % w) - 4);
            x <= Math.min(w - 1, (i % w) + 4);
            x++
          )
            if (alpha[y * w + x] > 0.76) {
              core = true;
              break;
            }
        if (!core) a = 0;
      }
      mask.data[i * 4 + 3] = 255 * Math.max(0, Math.min(1, (a - 0.08) / 0.89));
      if (a > 0.5) count++;
      if (a > 0.1) {
        const x = i % w,
          y = Math.floor(i / w);
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
    if (count < w * h * 0.001) throw Error("No portrait found");
    p.putImageData(mask, 0, 0);
    const cut = document.createElement("canvas");
    cut.width = image.width;
    cut.height = image.height;
    const ctx = cut.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(canvas, 0, 0, cut.width, cut.height);
    ctx.globalCompositeOperation = "source-in";
    ctx.drawImage(image, 0, 0);
    const black = document.createElement("canvas");
    const sx = cut.width / w,
      sy = cut.height / h;
    const pad = Math.max(
      3,
      Math.round(0.035 * Math.max((right - left) * sx, (bottom - top) * sy)),
    );
    black.width = Math.ceil((right - left + 1) * sx) + 2 * pad;
    black.height = Math.ceil((bottom - top + 1) * sy) + 2 * pad;
    const b = black.getContext("2d");
    b.fillRect(0, 0, black.width, black.height);
    b.drawImage(cut, pad - Math.floor(left * sx), pad - Math.floor(top * sy));
    return { cut, black };
  } catch (err) {
    console.warn("Using lightweight cutout", err);
    worker?.terminate();
    worker = null;
    return fallback(image);
  }
}
