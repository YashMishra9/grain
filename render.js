import { target } from "./eyes";
import { swarm } from "./swarm";
const W = 1080,
  H = 1920;
const bayer = new Uint8Array(64);
for (let i = 0; i < 64; i++) {
  let x = i % 8,
    y = i >> 3;
  for (let k = 0; k < 3; k++, x >>= 1, y >>= 1)
    bayer[i] = 4 * bayer[i] + 2 * ((x ^ y) & 1) + (y & 1);
}

// Shuffle each Bayer tile independently, keeping all 64 thresholds.
const dots = new Uint8Array(256 * 256);
let state = 7241;
function random() {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
  return state / 4294967296;
}
for (let j = 0; j < 256; j += 8)
  for (let i = 0; i < 256; i += 8) {
    const tile = bayer.slice();
    for (let k = 63; k >= 0; k--) {
      const index = Math.floor(random() * (k + 1));
      dots[(j + (k >> 3)) * 256 + i + (k & 7)] = tile[index] * 4 + 2;
      tile[index] = tile[k];
    }
  }
// Reference eye separation in a 180px-wide decode, indexed by 30fps frame.
const spacing = [
  [0, 42],
  [150, 42],
  [177, 42],
  [204, 43],
  [231, 43],
  [258, 44],
  [285, 47],
  [312, 51],
  [339, 56],
  [366, 62],
  [393, 69],
  [420, 77],
  [447, 84],
  [474, 92],
  [501, 101],
  [528, 111],
  [555, 121],
  [582, 133],
  [609, 146],
  [636, 158],
  [663, 165],
  [693, 165],
];
function eyeSpacing(frame) {
  for (let i = 1; i < spacing.length; i++) {
    const [a, x] = spacing[i - 1],
      [b, y] = spacing[i];
    if (frame <= b) return x + ((y - x) * (frame - a)) / (b - a);
  }
  return 165;
}
function motion(img, t, speed) {
  const frame = Math.floor(t * 694 + 0.001);
  const eye = target(img);
  // Begin with the complete photo. Catch up to reference framing after assembly.
  const lead = Math.min(1, Math.max(0, (frame - 144) / 116));
  const ease = lead * lead * (3 - 2 * lead);
  const progress = (eyeSpacing(frame) - 42) / 123;
  const end = Math.max(1.55, Math.min(10, 0.81 / eye.span));
  const start = Math.min(end, Math.max(1, 0.22 / eye.span));
  const zoom =
    1 +
    (speed / 0.18) *
      ((start - 1) * ease +
        (end - start) * progress +
        0.045 * ease * (1 - progress));
  const aim = Math.min(1, (1 - 1 / zoom) / (1 - 1 / end));
  return [
    zoom,
    0.5 + (eye.x - 0.5) * aim,
    0.5 + (eye.y - 0.5) * aim,
    Number(frame >= 41),
  ];
}
function code() {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const p = c.getContext("2d");
  p.fillStyle = "#100f10";
  p.fillRect(0, 0, W, H);
  p.translate(540, 960);
  p.font = "23px monospace";
  const lines = [
    "const pixel = sample(image, uv);",
    "float grain = noise(position);",
    "return mix(shadow, light, exposure);",
    "if (frame < duration) {",
    "  draw(texture, offset);",
    "}",
    "const size = [1080, 1920];",
    "  vec2 center = uv - 0.5;",
    "  luminance *= contrast;",
  ];
  for (let row = 0; row < 70; row++) {
    let x = -510 + 35 * (row % 5);
    for (let word of (lines[row % 9] + " " + lines[(row + 3) % 9]).split(" ")) {
      p.fillStyle = ["#eab675", "#cec2bf", "#c7c8b1", "#9dcacb", "#cf887f"][
        Math.floor(random() * 5)
      ];
      p.fillText(word, x, -935 + row * 32);
      x += (word.length + 1) * 14;
    }
  }
  p.resetTransform();
  const fade = p.createLinearGradient(0, 1430, 0, H);
  fade.addColorStop(0, "#0000");
  fade.addColorStop(1, "#000e");
  p.fillStyle = fade;
  p.fillRect(0, 0, W, H);
  return c;
}

const frag = `
precision highp float;
uniform sampler2D photo,pattern;
uniform float speed,t,seed,look;
uniform vec2 size,res;
uniform sampler2D intro,particles;
uniform vec3 crop;

vec3 sampleFit(vec2 pos){
 if(any(lessThan(pos,vec2(0.)))||any(greaterThan(pos,vec2(1.))))return vec3(0.);
 return texture2D(photo,pos).rgb;
}
void main(){
 vec2 uv=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y)/res;
 vec2 px=uv*vec2(1080.,1920.);
 vec2 q=uv-.5;
 vec2 ratio=vec2(.5625,1.)/size;
 vec2 d=q*ratio/min(ratio.x,ratio.y);
 if(look<.5){
   vec2 coord=crop.yz+d/crop.x;
   vec3 raw=sampleFit(coord);

   float l=dot(raw,vec3(.2126,.7152,.0722));

   float grain=texture2D(pattern,(px+floor(vec2(137.,293.)*seed))/256.).r;
   float vignette=1.-.34*smoothstep(.23,.59,length(q*vec2(1.05,1.)));
   l=pow(clamp((l-.072)*1.18,0.,1.),.77)*vignette;
   float f=floor(t*694.+.001);
   float threshold=texture2D(pattern,(floor(px/2.)+.5)/256.).r;
   // Blend fixed finer grain layers as the framing tightens. No moving UV grid.
   float dense=smoothstep(144.,672.,f);
   vec2 fineCell=floor(mat2(.8,-.6,.6,.8)*px/1.52);
   float fine=texture2D(pattern,(fineCell+.5)/256.).r;
   float micro=texture2D(pattern,px.yx/256.).r;
   float stipple=mix(step(threshold,l),.74*step(fine,l)+.26*step(micro,l),.70*dense);
   float print=.24*l+.76*stipple;
   if(f>=41. && f<144.)print=texture2D(particles,uv).r;
   print=clamp(print*(.86+grain*.28),0.,1.);
   vec3 ink=print*vec3(1.,.866,.811);
   if(f<41.)ink=texture2D(intro,vec2(uv.x,fract(uv.y+f*.009))).rgb;
   gl_FragColor=vec4(ink,1.);
   return;
 }
 vec3 col=sampleFit(.5+d/(1.+t*speed));
 if(t>.92) col=mix(col,sampleFit(.5+d*(1.+(1.-t)*speed)),smoothstep(.92,1.,t));
 float l=dot(col,vec3(.2126,.7152,.0722));
 if(look<1.5) l*=.83+.17*cos(px.y*1.0472);
 float n=fract(52.982*fract(dot(floor(px),vec2(.06711056,.00583715))+seed));
 l=clamp(l+(n-.5)*.23*step(.001,l),0.,1.)*(1.-.84*smoothstep(.17,.72,length(q)));
 gl_FragColor=vec4(l*vec3(1.,.881,.808),1.);
}`;
export function renderer(canvas) {
  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: false,
    preserveDrawingBuffer: true,
  });
  const intro = code();
  if (!gl) {
    const draw = cpu(canvas, intro);
    const resize = (scale) => {
      canvas.width = W * scale;
      canvas.height = H * scale;
    };
    resize(0.5);
    draw.resize = resize;
    return draw;
  }
  const program = gl.createProgram();
  function shader(type, source) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(program, s);
  }
  shader(
    gl.VERTEX_SHADER,
    "attribute vec2 pos; void main(){gl_Position=vec4(pos,0.,1.);}",
  );
  shader(gl.FRAGMENT_SHADER, frag);
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );
  const a = gl.getAttribLocation(program, "pos");
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  const loc = (name) => gl.getUniformLocation(program, name);
  const T = gl.TEXTURE_2D;
  ["photo", "intro", "pattern", "particles"].forEach((name, i) => {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(T, gl.createTexture());
    gl.uniform1i(loc(name), i);
    for (const k of [gl.TEXTURE_MAG_FILTER, gl.TEXTURE_MIN_FILTER])
      gl.texParameteri(T, k, i === 2 || i === 3 ? gl.NEAREST : gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(T, k, i === 2 ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    if (i === 3)
      gl.texImage2D(
        T,
        0,
        gl.LUMINANCE,
        540,
        960,
        0,
        gl.LUMINANCE,
        gl.UNSIGNED_BYTE,
        null,
      );
    if (i === 1) gl.texImage2D(T, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, intro);
    if (i === 2)
      gl.texImage2D(
        T,
        0,
        gl.LUMINANCE,
        256,
        256,
        0,
        gl.LUMINANCE,
        gl.UNSIGNED_BYTE,
        dots,
      );
  });
  gl.activeTexture(gl.TEXTURE0);
  const crop = loc("crop");
  const u = ["speed", "t", "seed", "look"].map(loc),
    size = loc("size"),
    res = loc("res");
  const fly = swarm(dots);
  let last;
  return (img, t, { speed, look }) => {
    if (last !== img) {
      gl.texImage2D(T, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.uniform2f(size, img.width, img.height);
      last = img;
    }
    const [z, x, y] = motion(img, t, speed);
    const frame = Math.floor(t * 694 + 0.001);
    if (!look && frame >= 41 && frame < 144) {
      gl.activeTexture(gl.TEXTURE3);
      gl.texSubImage2D(
        T,
        0,
        0,
        0,
        540,
        960,
        gl.LUMINANCE,
        gl.UNSIGNED_BYTE,
        fly(img, [z, x, y], frame),
      );
      gl.activeTexture(gl.TEXTURE0);
    }
    gl.uniform3f(crop, z, x, y);

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(res, canvas.width, canvas.height);
    [speed, t, Math.random(), look].forEach((v, i) => gl.uniform1f(u[i], v));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
function cpu(canvas, intro) {
  const fly = swarm(dots);
  const p = canvas.getContext("2d", { willReadFrequently: true });
  return (img, t, { speed, look }) => {
    const w = canvas.width,
      h = canvas.height,
      r = w / W;
    const [zoom, cx, cy, reveal] = motion(img, t, speed);
    p.save();
    p.scale(r, r);
    p.fillStyle = "black";
    p.fillRect(0, 0, W, H);
    if (!look && !reveal) {
      const shift = Math.floor(t * 694) * 0.009 * H;
      p.drawImage(intro, 0, -shift);
      p.drawImage(intro, 0, H - shift);
      p.restore();
      return;
    }
    p.translate(W / 2, H / 2);
    const height = H;
    function draw(z) {
      const s = z * Math.min(W / img.width, H / img.height);
      p.drawImage(
        img,
        -img.width * s * (look ? 0.5 : cx),
        -img.height * s * (look ? 0.5 : cy),
        img.width * s,
        img.height * s,
      );
    }
    draw(look ? 1 + t * speed : zoom);
    if (t > 0.92 && look) {
      let f = (t - 0.92) / 0.08;
      p.globalAlpha = f * f * (3 - 2 * f);
      draw(look ? 1 / (1 + (1 - t) * speed) : 1.16);
      p.globalAlpha = 1;
    }
    let g = p.createRadialGradient(0, 0, 190, 0, 0, height * 0.72);
    g.addColorStop(0, "#0000");
    g.addColorStop(1, look ? "#000d" : "#0005");
    p.fillStyle = g;
    p.fillRect(-H, -H, H * 2, H * 2);
    p.restore();
    const data = p.getImageData(0, 0, w, h),
      d = data.data;
    const frame = Math.floor(t * 694 + 0.001),
      field = !look && frame < 144 ? fly(img, [zoom, cx, cy], frame) : null;

    for (let i = 0; i < d.length; i += 4) {
      let x = (((i / 4) % w) + 0.5) / r,
        y = (Math.floor(i / 4 / w) + 0.5) / r;

      let l = d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722;
      if (!look) {
        const threshold = dots[((y >> 1) & 255) * 256 + ((x >> 1) & 255)] / 255;
        const f = Math.min(1, Math.max(0, (frame - 144) / 528));
        const dense = 0.7 * f * f * (3 - 2 * f);
        const fine =
          dots[
            (Math.floor((0.8 * y - 0.6 * x) / 1.52) & 255) * 256 +
              (Math.floor((0.8 * x + 0.6 * y) / 1.52) & 255)
          ] / 255;
        const micro = dots[(x & 255) * 256 + (y & 255)] / 255;
        const lum = Math.min(1, Math.max(0, (l / 255 - 0.072) * 1.18)) ** 0.77;
        l =
          (field
            ? field[(y >> 1) * 540 + (x >> 1)]
            : 255 *
              (0.24 * lum +
                0.76 *
                  ((1 - dense) * (lum > threshold) +
                    dense * (0.74 * (lum > fine) + 0.26 * (lum > micro))))) *
          (0.86 + 0.28 * Math.random());
      }
      if (look === 1) l *= 0.83 + 0.17 * Math.cos(y * 1.0472);
      if (look && l) l += (Math.random() - 0.5) * 59;
      d[i] = l;
      d[i + 1] = l * 0.881;
      d[i + 2] = l * 0.808;
    }
    p.putImageData(data, 0, 0);
  };
}
