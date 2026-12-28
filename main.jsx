import { isolate, savePNG } from "./person";
import React, { useRef, useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { renderer } from "./render";
import "./style.css";

function App() {
  const canvas = useRef(),
    input = useRef(),
    bar = useRef(),
    engine = useRef({});
  const e = engine.current;
  const [look, L] = useState(0),
    [speed, S] = useState(0.18),
    [laptop, F] = useState(true);
  const [paused, P] = useState(false),
    [busy, B] = useState(false),
    [ready, R] = useState(false),
    [error, E] = useState(""),
    [drag, D] = useState(false),
    [custom, C] = useState(false);
  const [removed, setRemoved] = useState(false),
    [working, setWorking] = useState(false);
  async function background() {
    if (!e.original || working || busy) return;
    E("");
    if (removed) {
      e.img = e.original;
      setRemoved(false);
      restart();
      return;
    }
    setWorking(true);
    e.processing = true;
    try {
      e.person ??= await isolate(e.original);
      e.img = e.person.black;
      setRemoved(true);
      restart();
    } catch {
      E("Could not isolate the person. Try another photo or enable WebGL.");
    } finally {
      e.processing = false;
      setWorking(false);
    }
  }
  const total = look === 0 ? 694 : 300;
  const seconds = look === 0 ? "23.13" : "10";
  Object.assign(e, {
    duration: (total * 1000) / 30,
    look,
    speed,
    laptop,
    paused,
  });
  function restart() {
    e.time = 0;
    e.reset = true;
    P(false);
  }
  async function load(file) {
    if (e.recording || e.processing) return;
    const id = (e.loadId = Symbol()),
      img = new Image();
    E("");
    try {
      img.src = file ? URL.createObjectURL(file) : "./demo.png";
      await img.decode();
      if (id !== e.loadId || e.recording || e.processing) return;
      if (Math.max(img.width, img.height) > 4096) {
        const s = 4096 / Math.max(img.width, img.height);
        const c = document.createElement("canvas");
        c.width = img.width * s;
        c.height = img.height * s;
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        e.img = c;
      } else e.img = img;
      e.original = e.img;
      e.person = null;
      setRemoved(false);
      restart();
      P(false);
      R(true);
      C(!!file);
    } catch {
      E("Choose a readable photo, such as a JPEG or PNG.");
    } finally {
      if (file) URL.revokeObjectURL(img.src);
    }
  }
  useEffect(() => {
    e.draw = renderer(canvas.current);
    load();
    let raf,
      last = performance.now();
    function tick(now) {
      if (e.img && !e.recording) {
        if (!e.paused && !e.reset)
          e.time = (e.time + Math.min(100, now - last)) % e.duration;
        e.reset = false;
        e.draw(e.img, e.time / e.duration, e);
        bar.current.style.transform = "scaleX(" + e.time / e.duration + ")";
      }
      last = now;
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  function record() {
    const c = canvas.current;
    let stream, timer, rec;
    function finish() {
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
      e.draw.resize?.(0.5);
      e.recording = false;
      B(false);
      restart();
    }
    try {
      E("");
      e.draw.resize?.(1);
      e.recording = true;
      B(true);
      const mimeType = [
        "video/mp4;codecs=avc1.420028",
        "video/mp4",
        "video/webm;codecs=vp8",
        "video/webm",
      ].find((m) => MediaRecorder.isTypeSupported(m));
      if (!mimeType) throw Error();
      stream = c.captureStream(0);
      const track = stream.getVideoTracks()[0];
      if (!track.requestFrame) {
        track.stop();
        stream = c.captureStream(30);
      }
      rec = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 18000000,
      });
      const parts = [];
      rec.ondataavailable = (ev) => parts.push(ev.data);
      rec.onerror = () => {
        parts.length = 0;
        E("Recording failed. Try another browser.");
        finish();
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (!parts.some((p) => p.size)) {
          finish();
          return E("No video recorded. Try another browser.");
        }
        const link = document.createElement("a");
        let blob = new Blob(parts, { type: mimeType });
        try {
          blob = await (
            await import("./timing")
          ).retime(blob, c, total, (i) => {
            e.draw(e.img, i / total, e);
            bar.current.style.transform = "scaleX(" + i / total + ")";
          });
        } catch {
          return E("Could not finalize video. Try Chrome.");
        } finally {
          finish();
        }
        link.href = URL.createObjectURL(blob);
        link.download = "Grain." + (mimeType.includes("mp4") ? "mp4" : "webm");
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      };
      rec.start();

      let frame = 0;
      function step() {
        if (frame === total) {
          rec.stop();
          return;
        }
        e.draw(e.img, frame / total, e);
        if (track.requestFrame) track.requestFrame();
        bar.current.style.transform = "scaleX(" + ++frame / total + ")";
        timer = setTimeout(step, track.requestFrame ? 34 : 33);
      }
      step();
    } catch {
      finish();
      E("Video export is unavailable here. Try Chrome or Safari.");
    }
  }
  return (
    <main
      onDragOver={(ev) => {
        ev.preventDefault();
        D(true);
      }}
      onDragLeave={(ev) => {
        if (!ev.currentTarget.contains(ev.relatedTarget)) D(false);
      }}
      onDrop={(ev) => {
        ev.preventDefault();
        D(false);
        load(ev.dataTransfer.files[0]);
      }}
    >
      <header>
        <h1>
          <i />
          Grain
        </h1>
        <button
          disabled={busy || working}
          onClick={() => input.current.click()}
        >
          <span>＋</span> {custom ? "Replace" : "Add photo"}
        </button>
      </header>
      <input
        hidden
        ref={input}
        type="file"
        accept="image/*"
        onChange={(ev) => {
          if (ev.target.files.length) load(ev.target.files[0]);
          ev.target.value = "";
        }}
      />
      <section className={drag ? "drag" : ""}>
        <canvas
          width="1080"
          height="1920"
          ref={canvas}
          onClick={() => !busy && P(!paused)}
        />
        {drag && <strong>Drop photo here</strong>}
        <footer>
          <button
            aria-label={paused ? "Play" : "Pause"}
            disabled={busy || working}
            onClick={() => P(!paused)}
          >
            {paused ? "▶" : "❚❚"}
          </button>
          <button
            aria-label="Replay from start"
            title="Replay from start"
            disabled={busy || working}
            onClick={restart}
          >
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M3 4v6h6M3 10a9 9 0 1 1 1 7" />
            </svg>
          </button>
          <div>
            <b ref={bar} />
          </div>
          {seconds}s
        </footer>
      </section>
      <fieldset disabled={busy || working}>
        <nav>
          {["Stipple", "Scanline", "Grain only"].map((s, i) => (
            <button
              key={s}
              aria-pressed={look === i}
              onClick={() => {
                L(i);
                restart();
              }}
            >
              <i />
              {s}
            </button>
          ))}
        </nav>
        <label>
          Zoom speed
          <input
            type="range"
            min="0"
            max="36"
            value={Math.round(speed * 100)}
            onChange={(ev) => S(ev.target.value / 100)}
            style={{ "--pct": (speed / 0.36) * 100 + "%" }}
          />
          <output>{(1 + speed * (look === 0 ? 16 : 1)).toFixed(2)}×</output>
        </label>
        <label>
          Laptop frame
          <button
            role="switch"
            aria-label="Laptop frame"
            aria-checked={laptop}
            onClick={() => {
              F(!laptop);
              restart();
            }}
          />
        </label>
        <div className="person">
          <label htmlFor="remove">
            {working ? "Isolating person…" : "Remove background"}
          </label>
          {removed && (
            <button className="png" onClick={() => savePNG(e.person.cut)}>
              Save PNG ↓
            </button>
          )}
          <button
            id="remove"
            role="switch"
            disabled={!ready}
            aria-label="Remove background"
            aria-checked={removed}
            onClick={background}
          />
        </div>
        <button className="export" disabled={!ready} onClick={record}>
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5" />
          </svg>
          {busy ? "Exporting…" : "Export"}
        </button>
      </fieldset>
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        <p>1080 × 1920　·　30 fps　·　{seconds} sec</p>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")).render(<App />);
