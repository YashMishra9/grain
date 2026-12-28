# Grain

A local photo-to-loop editor built with React, Vite and WebGL. Run npm ci and npm run dev, or npm run build for a static dist directory. The included portrait is AI-generated. Photos selected by visitors stay in memory in their own browser.

Stipple shuffles the 64 Bayer thresholds independently in each screen-space tile, then adds animated film grain. With the laptop enabled, the ten-second clip opens on code, resolves through static into a portrait and pushes toward the upper center of the photo before dissolving back to code. The preview starts at 1.9 seconds. Zoom speed controls the final magnification relative to the opening portrait. Scanline and Grain only retain their linear push. With Laptop frame on, the crop fills the tilted screen. Turn it off for full bleed.

Keep the tab visible while exporting. MediaRecorder captures the canvas, then Mediabunny repackages the encoded frames on a ten-second timeline without re-encoding. Manual capture runs slower than playback to give the encoder time to finish. Browser performance and codec support can affect frame count. A Canvas 2D path is available without WebGL.
If MediaRecorder drops frames and WebCodecs is supported, Grain renders again directly from the canvas to recover all 300 frames.
