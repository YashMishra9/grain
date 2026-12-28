import {
  CanvasSource,
  Input,
  BlobSource,
  MP4,
  WEBM,
  Output,
  BufferTarget,
  Mp4OutputFormat,
  WebMOutputFormat,
  EncodedPacketSink,
  EncodedVideoPacketSource,
} from "mediabunny";

// MediaRecorder timestamps reflect wall time. Reuse the encoded packets without
// recompression so the offline render runs at the intended playback speed.
export async function retime(blob, canvas, total, render) {
  const mp4 = blob.type.includes("mp4");
  const input = new Input({
    source: new BlobSource(blob),
    formats: [MP4, WEBM],
  });
  const track = await input.getPrimaryVideoTrack();
  const decoderConfig = await track.getDecoderConfig();
  const source = new EncodedVideoPacketSource(await track.getCodec());
  const output = new Output({
    format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat(),
    target: new BufferTarget(),
  });
  output.addVideoTrack(source, { frameRate: 30 });
  const frames = [];
  for await (const packet of new EncodedPacketSink(track).packets())
    frames.push(packet);
  if (!frames.length) throw Error();

  if (frames.length < total && window.VideoEncoder) {
    try {
      const retry = new Output({
        format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat(),
        target: new BufferTarget(),
      });
      const video = new CanvasSource(canvas, {
        codec: mp4 ? "avc" : "vp8",
        bitrate: 18000000,
      });
      retry.addVideoTrack(video, { frameRate: 30 });
      await retry.start();
      for (let i = 0; i < total; i++) {
        render(i);
        await video.add(i / 30, 1 / 30);
      }
      await retry.finalize();
      input.dispose();
      return new Blob([retry.target.buffer], { type: blob.type });
    } catch {
      /* Keep the recorder output when WebCodecs is unavailable. */
    }
  }
  await output.start();
  const count = Math.min(total, frames.length);
  for (let i = 0; i < count; i++) {
    const timestamp = Math.round((i * total) / count) / 30;
    const duration = Math.round(((i + 1) * total) / count) / 30 - timestamp;
    await source.add(frames[i].clone({ timestamp, duration }), {
      decoderConfig,
    });
  }
  await output.finalize();
  input.dispose();
  return new Blob([output.target.buffer], { type: blob.type });
}
