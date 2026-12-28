# Grain

A local photo-to-loop editor built with React, Vite and WebGL. Run npm ci and npm run dev, or npm run build for a static dist directory. The included portrait is AI-generated. Photos selected by visitors stay in memory in their own browser.

The shader uses a fixed Bayer 8×8 grid in output pixels. The slider sets the final magnification of a ten-second linear push. During the last 800 ms a second moving exposure fades in to match the opening crop. With Laptop frame on, the crop fills the tilted screen. Turn it off for full bleed.

Keep the tab visible while exporting. MediaRecorder captures the canvas, then Mediabunny repackages the encoded frames on a ten-second timeline without re-encoding. Manual capture runs slower than playback to give the encoder time to finish. Browser performance and codec support can affect frame count. A Canvas 2D path is available without WebGL.
If MediaRecorder drops frames and WebCodecs is supported, Grain renders again directly from the canvas to recover all 300 frames.
