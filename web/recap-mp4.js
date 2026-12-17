// 确定性导出。时间戳来自帧号和采样位置，与机器渲染速度、刷新率无关。
import { duration } from './recap.js';
import { ArrayBufferTarget, Muxer } from './vendor/mp4-muxer.mjs';

const fps = 30;
const video = {codec:'avc1.420028', width:1080, height:1920, framerate:fps, bitrate:5500000,
  latencyMode:'quality', avc:{format:'avc'}};
const audio = {codec:'mp4a.40.2', sampleRate:48000, numberOfChannels:2, bitrate:128000};

export async function supportsMp4(sound) {
  try {
    return (await VideoEncoder.isConfigSupported(video)).supported &&
      (!sound || (await AudioEncoder.isConfigSupported(audio)).supported);
  } catch { return false; }
}

async function encodeAudio(buffer, muxer, signal) {
  const {sampleRate, numberOfChannels} = audio;
  if (buffer.sampleRate !== sampleRate || buffer.numberOfChannels !== numberOfChannels) throw Error('配乐格式不匹配');
  let failure;
  const encoder = new AudioEncoder({
    output(chunk, meta) {
      try { muxer.addAudioChunk(chunk, meta); } catch (error) { failure = error; }
    },
    error(error) { failure = error; },
  });
  try {
    encoder.configure(audio);
    const frames = sampleRate * duration;
    for (let offset=0; offset<frames; offset+=16384) {
      signal.throwIfAborted();
      const n = Math.min(16384, frames-offset);
      const samples = new Float32Array(n*numberOfChannels);
      for (let ch=0;ch<numberOfChannels;ch++) buffer.copyFromChannel(samples.subarray(ch*n, (ch+1)*n), ch, offset);
      const block = new AudioData({format:'f32-planar', data:samples, numberOfFrames:n, sampleRate,
        numberOfChannels, timestamp:Math.round(offset * 1e6 / sampleRate)});
      try { encoder.encode(block); } finally { block.close(); }
    }
    await encoder.flush();
    if (failure) throw failure;
  } finally { if (encoder.state !== 'closed') encoder.close(); }
}

export async function encodeMp4(canvas, render, buffer, signal, progress) {
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({target, fastStart:'in-memory', firstTimestampBehavior:'offset',
    video:{codec:'avc',width:video.width,height:video.height,frameRate:fps},
    ...(buffer && {audio:{codec:'aac',numberOfChannels:audio.numberOfChannels,sampleRate:audio.sampleRate}}),
  });
  if (buffer) await encodeAudio(buffer, muxer, signal);
  let failure, written = 0;
  const encoder = new VideoEncoder({
    output(chunk, meta) {
      try { muxer.addVideoChunk(chunk, meta); written++; }
      catch (error) { failure = error; }
    },
    error(error) { failure = error; },
  });
  try {
    encoder.configure(video);
    const timestamp = index => Math.round(index * 1e6 / fps);
    for (let i=0; i<duration*fps; i++) {
      signal.throwIfAborted();
      if (failure) throw failure;
      render(i/fps);
      const frame = new VideoFrame(canvas, {timestamp:timestamp(i),duration:timestamp(i+1)-timestamp(i)});
      try { encoder.encode(frame, {keyFrame:i % (2*fps) === 0}); } finally { frame.close(); }
      // 及时释放已排队的全高清原始帧，并让界面能处理取消操作。
      if (encoder.encodeQueueSize > 6) await encoder.flush();
      if (i % 5 === 0) {
        progress(i / (duration*fps));
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    }
    await encoder.flush();
    if (failure) throw failure;
    if (written !== fps * duration) throw Error('视频帧不完整');
    muxer.finalize();
    return {blob:new Blob([target.buffer], {type:'video/mp4'}), ext:'mp4'};
  } finally { if (encoder.state !== 'closed') encoder.close(); }
}
