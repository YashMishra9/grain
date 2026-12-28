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

function frame() {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const p = c.getContext("2d");
  p.fillStyle = "#030306";
  p.fillRect(0, 0, W, H);
  p.translate(540, 840);
  p.rotate(angle);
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
void main(){
 vec2 uv=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y)/res;
 vec2 px=uv*vec2(1080.,1920.);
 vec2 q=uv-.5;
 if(laptop>.5){
   vec2 a=px-vec2(540.,840.);
   q=mat2(cos(.22),-sin(.22),sin(.22),cos(.22))*a/1240.;
   if(abs(q.y)>.5){gl_FragColor=texture2D(desk,uv);return;}
 }
 vec2 ratio=vec2(laptop>.5?1.:.5625,1.)/size;
 vec2 d=q*ratio/max(ratio.x,ratio.y);
 vec3 col=texture2D(photo,.5+d/(1.+t*speed)).rgb;
 if(t>.92) col=mix(col,texture2D(photo,.5+d*(1.+(1.-t)*speed)).rgb,smoothstep(.92,1.,t));
 float l=dot(col,vec3(.2126,.7152,.0722));
 float b=texture2D(pattern,(floor(px/1.5)+.5)/8.).r-.5;
 if(look<.5) l=mix(l,step(.5,l+b),.40);
 else if(look<1.5) l*=.83+.17*cos(px.y*1.0472);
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
  const desk = frame();
  if (!gl) {
    const draw = cpu(canvas, desk);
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
  ["photo", "desk", "pattern"].forEach((name, i) => {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(T, gl.createTexture());
    gl.uniform1i(loc(name), i);
    for (const k of [gl.TEXTURE_MAG_FILTER, gl.TEXTURE_MIN_FILTER])
      gl.texParameteri(T, k, i === 2 ? gl.NEAREST : gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(T, k, i === 2 ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    if (i === 1) gl.texImage2D(T, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, desk);
    if (i === 2)
      gl.texImage2D(
        T,
        0,
        gl.LUMINANCE,
        8,
        8,
        0,
        gl.LUMINANCE,
        gl.UNSIGNED_BYTE,
        bayer.map((v) => 4 * v + 2),
      );
  });
  gl.activeTexture(gl.TEXTURE0);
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
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(res, canvas.width, canvas.height);
    [speed, t, Math.random(), look, +laptop].forEach((v, i) =>
      gl.uniform1f(u[i], v),
    );
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
function cpu(canvas, desk) {
  const p = canvas.getContext("2d", { willReadFrequently: true });
  return (img, t, { speed, look, laptop }) => {
    const w = canvas.width,
      h = canvas.height,
      r = w / W;
    p.save();
    p.scale(r, r);
    if (laptop) p.drawImage(desk, 0, 0);
    p.translate(540, laptop ? 840 : 960);
    if (laptop) p.rotate(angle);
    const height = laptop ? 1240 : H;
    p.beginPath();
    p.rect(-height / 2, -height / 2, height, height);
    p.clip();
    function draw(z) {
      let s =
        z * Math.max((laptop ? height : W) / img.width, height / img.height);
      p.drawImage(
        img,
        (-img.width * s) / 2,
        (-img.height * s) / 2,
        img.width * s,
        img.height * s,
      );
    }
    draw(1 + t * speed);
    if (t > 0.92) {
      let f = (t - 0.92) / 0.08;
      p.globalAlpha = f * f * (3 - 2 * f);
      draw(1 / (1 + (1 - t) * speed));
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
    for (let i = 0; i < d.length; i += 4) {
      let x = (((i / 4) % w) + 0.5) / r,
        y = (Math.floor(i / 4 / w) + 0.5) / r;
      if (laptop && Math.abs((y - 840) * 0.9759 - (x - 540) * 0.2182) > 620)
        continue;
      let l = d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722;
      if (!look)
        l =
          0.6 * l +
          (l >
          253 -
            4 * bayer[(Math.floor(y / 1.5) & 7) * 8 + (Math.floor(x / 1.5) & 7)]
            ? 102
            : 0);
      if (look === 1) l *= 0.83 + 0.17 * Math.cos(y * 1.0472);
      l += (Math.random() - 0.5) * 59;
      d[i] = l;
      d[i + 1] = l * 0.881;
      d[i + 2] = l * 0.808;
    }
    p.putImageData(data, 0, 0);
  };
}

