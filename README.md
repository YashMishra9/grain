# Grain

A local photo-to-loop editor built with React, Vite and WebGL. Run npm ci and npm run dev, or npm run build for a static dist directory. The included portrait is AI-generated. Photos selected by visitors stay in memory in their own browser.

Stipple shuffles the 64 Bayer thresholds independently in each screen-space tile, then adds animated film grain. With the laptop enabled, the 694-frame Stipple export opens on code, cuts to static at frame 41 and resolves into a portrait around frame 120. The push follows sampled eye spacing from the reference and ends on the eyes. Playback cuts back to code on repeat. The preview and export start at frame zero. Replay restarts the transition. Between seconds two and four, scattered grains settle into the selected photo, with or without the laptop frame. Zoom speed controls the final magnification relative to the opening portrait. Scanline and Grain only retain their linear push. With Laptop frame on, the crop fills the tilted screen. Turn it off for full bleed.

Keep the tab visible while exporting. MediaRecorder captures the canvas, then Mediabunny repackages the encoded frames on a ten-second timeline without re-encoding. Manual capture runs slower than playback to give the encoder time to finish. Browser performance and codec support can affect frame count. A Canvas 2D path is available without WebGL.
If MediaRecorder drops frames and WebCodecs is supported, Grain renders again directly from the canvas to recover all 300 frames.


Remove background runs MediaPipe Selfie Segmentation in your browser when requested. The video shows the person over black. Save PNG preserves transparency and the uncropped image dimensions up to 4096 px on the longest side. Edges can be imperfect. The Vite config copies the MediaPipe runtime and models from npm so they are served from the same site.

Stipple projects grains along individual bent paths onto a two-pixel screen grid. Their final intensities come from the selected image, and the zoom keeps sampling the same grain thresholds.
