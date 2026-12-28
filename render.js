const W = 1080,
  H = 1920,
  angle = 0.22;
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
function smooth(a, b, t) {
  const f = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return f * f * (3 - 2 * f);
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
function motion(img, t, speed, laptop) {
  const wide = img.width > img.height;
  const frame = Math.floor(t * 694 + 1e-5);
  const progress = (eyeSpacing(frame) - 42) / 123;
  const z = (laptop ? (wide ? 1.2 : 1.08) : 1.16) * (1 + speed * 16 * progress);
  const x = wide ? 0.518 : 0.5,
    y = wide ? 0.345 : 0.43;
  const reveal = Number(frame >= 41);
  const focus = smooth(88, 121, frame);
  return [z, x + (0.007 * progress) / z, y + 0.065 / z, reveal, focus];
}
function frame(stipple = false) {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const p = c.getContext("2d");
  p.fillStyle = "#030306";
  p.fillRect(0, 0, W, H);
  p.translate(540, 840);
  p.rotate(stipple ? 0.49 : angle);
  p.shadowColor = "#ffcbaa52";
  p.shadowBlur = 90;
  p.fillStyle = "#191719";
  p.fillRect(-1400, -651, 2800, 1310);
  p.shadowBlur = 0;
  p.fillStyle = "#494143";
  p.fillRect(-1400, -651, 2800, 3);
  p.fillStyle = "#08080a";
  p.fillRect(-1400, -644, 2800, 1285);
  p.fillStyle = "#262326";
  p.fillRect(-1400, 675, 2800, 2);
  p.transform(1, 0, -0.35, 0.74, 0, 709);
  p.textAlign = "center";
  p.font = "24px monospace";
  [
    "☀ ◇ ◀ ▶ ▷ + − ◁",
    "1 2 3 4 5 6 7 8 9 0",
    "Q W E R T Y U I O P",
    "A S D F G H J K L ;",
    "Z X C V B N M , . /",
  ].forEach((row, j) => {
    row.split(" ").forEach((key, i) => {
      let x = (i - 5) * 159 + j * 31,
        y = j * 150;
      p.beginPath();
      p.roundRect(x - 72, y, 145, 137, 15);
      p.strokeStyle = "#595864";
      p.lineWidth = 3;
      p.stroke();
      p.fillStyle = "#a3a4b2";
      p.fillText(key, x, y + 72);
    });
  });

  if (stipple) {
    p.setTransform(1, 0, 0, 1, 540, 840);
    p.rotate(0.49);
    p.fillStyle = "#211c1c";
    p.fillRect(-1400, -620, 2800, 1240);
    p.font = "16px monospace";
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
    for (let row = 0; row < 55; row++) {
      let x = -510 + 35 * (row % 5);
      for (let word of (lines[row % 9] + " " + lines[(row + 3) % 9]).split(
        " ",
      )) {
        p.fillStyle = ["#eab675", "#cec2bf", "#c7c8b1", "#9dcacb", "#cf887f"][
          Math.floor(random() * 5)
        ];
        p.fillText(word, x, -601 + row * 22);
        x += (word.length + 1) * 10;
      }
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
uniform sampler2D photo,desk,pattern;
uniform float speed,t,seed,look,laptop;
uniform vec2 size,res;
uniform sampler2D intro;
uniform vec3 crop;
uniform vec2 phase;
void main(){
 vec2 uv=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y)/res;
 vec2 px=uv*vec2(1080.,1920.);
 vec2 q=uv-.5;
 if(laptop>.5){
   vec2 a=px-vec2(540.,840.);
   float angle=look<.5?.49:.22;
   q=mat2(cos(angle),-sin(angle),sin(angle),cos(angle))*a/1240.;
   if(look<.5 && abs(q.y)>.5){gl_FragColor=texture2D(intro,uv);return;}
   if(abs(q.y)>.5){gl_FragColor=texture2D(desk,uv);return;}
 }
 vec2 ratio=vec2(laptop>.5?1.:.5625,1.)/size;
 vec2 d=q*ratio/max(ratio.x,ratio.y);
 if(look<.5){
   vec2 coord=crop.yz+d/crop.x;
   vec3 raw=texture2D(photo,coord).rgb;

   float l=dot(raw,vec3(.2126,.7152,.0722));
   float dotValue=texture2D(pattern,px/256.).r;
   float grain=texture2D(pattern,(px+floor(vec2(137.,293.)*seed))/256.).r;
   float vignette=1.-.97*smoothstep(.23,.59,length(q*vec2(1.05,1.)));
   l=pow(clamp((l-.072)*1.18,0.,1.),.77)*vignette;
   float f=floor(t*694.+.001);
   // A moving cloud crosses the screen, then settles from right to left.
   vec2 drift=vec2(f*5.,-f*1.7);
   vec2 cell=floor(mat2(.88,-.47,.47,.88)*(px-drift)/vec2(2.65,1.9));
   float dust=texture2D(pattern,(cell+.5)/256.).r;
   float scatter=texture2D(pattern,(cell.yx+vec2(29.,71.5))/256.).r;
   float edge=f+q.x*48.+(dust-.5)*15.;
   float clear=smoothstep(87.,116.,edge);
   float light=smoothstep(42.,78.,f-q.x*38.);
   if(f<138.){
     vec2 delta=vec2(dust-.5,scatter-.5)*vec2(.58,.29)*(1.-clear);
     float loose=dot(texture2D(photo,coord+delta).rgb,vec3(.2126,.7152,.0722));
     vec2 cloud=q+vec2(.21*(1.-smoothstep(50.,96.,f)),.025)+delta*.31;
     float density=(1.-smoothstep(.15,.52,length(cloud)))*light;
     float sparks=density*(.22+.64*loose);
     float speck=step(.99-sparks,.75*scatter+.25*grain);
     float mist=mix(sparks,speck,.8);
     l=mix(mist,l,clear);
   }
   vec2 fixedCell=floor(mat2(.8,-.6,.6,.8)*px/1.85);
   float fine=texture2D(pattern,(fixedCell+.5)/256.).r;
   float threshold=mix(grain,mix(dotValue,fine,.78),.93*clear);
   float print=mix(l,smoothstep(threshold-.044,threshold+.044,l),.56);
   print=clamp(print+(grain-.5)*.28,0.,1.)*smoothstep(.0,.08,l);
   vec3 ink=print*vec3(1.,.866,.811);
   float scroll=.38*smoothstep(0.,40.,f);
   vec2 offset=vec2(-.47,.496)*scroll*(1.-smoothstep(.35,.49,abs(q.y)));
   offset*=smoothstep(0.,.28,uv.x);
   gl_FragColor=vec4(mix(texture2D(intro,laptop>.5?uv+offset:vec2(.5,.43)+q*.46+offset*.3).rgb,ink,phase.x),1.);
   return;
 }
 vec3 col=texture2D(photo,.5+d/(1.+t*speed)).rgb;
 if(t>.92) col=mix(col,texture2D(photo,.5+d*(1.+(1.-t)*speed)).rgb,smoothstep(.92,1.,t));
 float l=dot(col,vec3(.2126,.7152,.0722));
 if(look<1.5) l*=.83+.17*cos(px.y*1.0472);
 float n=fract(52.982*fract(dot(floor(px),vec2(.06711056,.00583715))+seed));
 l=clamp(l+(n-.5)*.23,0.,1.)*(1.-.84*smoothstep(.17,.72,length(q)));
 gl_FragColor=vec4(l*vec3(1.,.881,.808),1.);
}`;
export function renderer(canvas) {
  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: false,
    preserveDrawingBuffer: true,
  });
  const desk = frame(),
    intro = frame(true);
  if (!gl) {
    const draw = cpu(canvas, desk, intro);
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
  ["photo", "desk", "pattern", "intro"].forEach((name, i) => {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(T, gl.createTexture());
    gl.uniform1i(loc(name), i);
    for (const k of [gl.TEXTURE_MAG_FILTER, gl.TEXTURE_MIN_FILTER])
      gl.texParameteri(T, k, i === 2 ? gl.NEAREST : gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(T, k, i === 2 ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    if (i === 1 || i === 3)
      gl.texImage2D(
        T,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        i === 3 ? intro : desk,
      );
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
  const crop = loc("crop"),
    phase = loc("phase");
  const u = ["speed", "t", "seed", "look", "laptop"].map(loc),
    size = loc("size"),
    res = loc("res");
  let last;
  return (img, t, { speed, look, laptop }) => {
    if (last !== img) {
      gl.texImage2D(T, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.uniform2f(size, img.width, img.height);
      last = img;
    }
    const [z, x, y, reveal, focus] = motion(img, t, speed, laptop);
    gl.uniform3f(crop, z, x, y);
    gl.uniform2f(phase, reveal, focus);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(res, canvas.width, canvas.height);
    [speed, t, Math.random(), look, +laptop].forEach((v, i) =>
      gl.uniform1f(u[i], v),
    );
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
function cpu(canvas, desk, intro) {
  const p = canvas.getContext("2d", { willReadFrequently: true });
  return (img, t, { speed, look, laptop }) => {
    const w = canvas.width,
      h = canvas.height,
      r = w / W;
    const [zoom, cx, cy, reveal, focus] = motion(img, t, speed, laptop);
    const theta = look ? angle : 0.49;
    p.save();
    p.scale(r, r);
    if (!look && !reveal) {
      if (laptop) p.drawImage(intro, 0, 0);
      else p.drawImage(intro, 292, 384, 496, 884, 0, 0, W, H);
      p.restore();
      return;
    }
    if (laptop) p.drawImage(look ? desk : intro, 0, 0);
    p.translate(540, laptop ? 840 : 960);
    if (laptop) p.rotate(theta);
    const height = laptop ? 1240 : H;
    p.beginPath();
    p.rect(-W * 2, -height / 2, W * 4, height);
    p.clip();
    function draw(z) {
      let s =
        z * Math.max((laptop ? height : W) / img.width, height / img.height);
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
    g.addColorStop(1, "#000d");
    p.fillStyle = g;
    p.fillRect(-H, -H, H * 2, H * 2);
    p.restore();
    const data = p.getImageData(0, 0, w, h),
      d = data.data;
    const cs = Math.cos(theta),
      sn = Math.sin(theta);
    for (let i = 0; i < d.length; i += 4) {
      let x = (((i / 4) % w) + 0.5) / r,
        y = (Math.floor(i / 4 / w) + 0.5) / r;
      if (laptop && Math.abs((y - 840) * cs - (x - 540) * sn) > 620) continue;
      let l = d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722;
      if (!look) {
        const f = t * 694,
          qx = (x - 540) / 1240,
          qy = (y - 840) / 1240;
        const noise = Math.random();
        const u = Math.floor((x - f * 5) / 2.65),
          v = Math.floor((y + f * 1.7) / 1.9);
        const dust = dots[((v & 255) << 8) + (u & 255)] / 255;
        const settled = smooth(87, 116, f + qx * 48 + (dust - 0.5) * 15);
        const stable =
          dots[
            ((Math.floor(y / 1.85) & 255) << 8) + (Math.floor(x / 1.85) & 255)
          ] / 255;
        const threshold =
          noise * (1 - 0.93 * settled) + stable * 0.93 * settled;
        let lum = Math.max(0, Math.min(1, (l / 255 - 0.072) * 1.18)) ** 0.77;
        if (settled < 1) {
          const density =
            (1 - smooth(0.15, 0.52, Math.sqrt(qx * qx + qy * qy))) *
            smooth(42, 78, f - qx * 38);
          const sparks = density * (0.28 + 0.58 * lum);
          lum =
            lum * settled +
            (1 - settled) *
              (0.2 * sparks +
                (0.75 * dust + 0.25 * noise > 0.99 - sparks ? 0.8 : 0));
        }
        l =
          255 *
          (0.44 * lum +
            0.56 * smooth(threshold - 0.044, threshold + 0.044, lum) +
            (noise - 0.5) * 0.28) *
          smooth(0, 0.08, lum);
      }
      if (look === 1) l *= 0.83 + 0.17 * Math.cos(y * 1.0472);
      if (look) l += (Math.random() - 0.5) * 59;
      d[i] = l;
      d[i + 1] = l * 0.881;
      d[i + 2] = l * 0.808;
    }
    p.putImageData(data, 0, 0);
  };
}

