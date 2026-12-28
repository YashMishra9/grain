# Grain

Run npm ci and npm run dev, or npm run build for a static site. The included demo portrait is AI-generated. User photos stay in the browser.

The 9:16 canvas fits the entire image with black margins as needed. Zoom starts at 1.00×. Increasing it adds a push after the Stipple reveal. The 694-frame Stipple sequence begins with code and sends individual grains along curved paths to positions sampled from the image. Scanline and Grain only run for ten seconds.

Keep the tab visible while exporting. MediaRecorder captures the canvas and Mediabunny normalizes the timeline. WebCodecs retries dropped frames when supported. Canvas 2D provides a fallback for WebGL.

Remove background loads the Apache-2.0 MODNet portrait model from this site on demand. The model runs locally through ONNX Runtime Web in a worker, combining original and mirrored predictions. MediaPipe Selfie Segmentation is a lighter fallback. The video fits the visible person while Save PNG retains the full transparent canvas, up to 4096 pixels on the longest side. Hair and overlapping subjects can still be imperfect.

Model source https://huggingface.co/Xenova/modnet/blob/main/onnx/model.onnx
