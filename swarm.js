const width = 540,
  height = 960;
// Each two-pixel grain owns its destination, intensity and flight parameters.
// Project forward, so a particle can cross other grains without changing identity.
export function swarm(pattern) {
  const pixels = new Uint8Array(width * height);
  const stride = 8;
  const points = new Float32Array(pixels.length * stride);
  let last,
    framed,
    end = 0,
    previous = -1;
  function seed(img, laptop, [zoom, cx, cy]) {
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    const p = c.getContext("2d");
    const side = laptop ? 620 : height;
    const scale =
      zoom * Math.max((laptop ? side : width) / img.width, side / img.height);
    p.translate(270, laptop ? 420 : 480);
    if (laptop) p.rotate(0.49);
    p.drawImage(
      img,
      -cx * img.width * scale,
      -cy * img.height * scale,
      img.width * scale,
      img.height * scale,
    );
    const data = p.getImageData(0, 0, width, height).data;
    let state = 97841;
    const rand = () =>
      (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
    end = 0;
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const dx = x - 270,
          dy = y - (laptop ? 420 : 480);
        const qx = laptop ? (0.88233 * dx + 0.47063 * dy) / 620 : dx / width;
        const qy = laptop ? (0.88233 * dy - 0.47063 * dx) / 620 : dy / height;
        if (Math.abs(qy) > 0.5) continue;
        const i = (y * width + x) * 4;
        const l =
          (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) /
          255;
        const v = Math.min(
          1,
          Math.max(0, (Math.hypot(qx * 1.05, qy) - 0.23) / 0.36),
        );
        const tone =
          Math.min(1, Math.max(0, (l - 0.072) * 1.18)) ** 0.77 *
          (1 - 0.97 * v * v * (3 - 2 * v));
        const threshold = pattern[(y & 255) * 256 + (x & 255)] / 255;
        const power = Math.round(
          255 * (0.24 * tone + 0.76 * (tone > threshold ? 1 : 0)),
        );
        if (power < 4) continue;
        points[end++] = x;
        points[end++] = y;
        points[end++] = power;
        points[end++] = -120 + (rand() - 0.5) * 410;
        points[end++] = -60 + (rand() - 0.5) * 370;
        points[end++] = (rand() - 0.5) * 210;
        points[end++] = 41 + rand() * 30;
        points[end++] = 108 - qx * 39 + rand() * 14;
      }
    last = img;
    framed = laptop;
    previous = -1;
  }
  return (img, laptop, crop, frame) => {
    if (img !== last || laptop !== framed) seed(img, laptop, crop);
    if (frame === previous) return pixels;
    previous = frame;
    pixels.fill(0);
    for (let j = 0; j < end; j += stride) {
      const start = points[j + 6];
      if (frame < start) continue;
      const u = Math.max(0, (points[j + 7] - frame) / (points[j + 7] - start));
      const drift = u * u * (3 - 2 * u),
        bend = 4 * u * (1 - u) * points[j + 5];
      const x = Math.round(points[j] + drift * points[j + 3] - 0.47 * bend);
      const y = Math.round(points[j + 1] + drift * points[j + 4] + 0.88 * bend);
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      const i = y * width + x;
      pixels[i] = Math.min(255, pixels[i] + points[j + 2]);
    }
    return pixels;
  };
}
