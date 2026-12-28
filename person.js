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
export async function isolate(image) {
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
