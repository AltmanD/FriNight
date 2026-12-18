import { drawFrame, duration } from './recap.js';

export async function encodeGif(story, sheet, signal, progress) {
  const { gifWriter } = await import('./gif.js');
  const canvas = document.createElement('canvas');
  canvas.width = 450; canvas.height = 800;
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  const gif = gifWriter(canvas.width, canvas.height, story.theme);
  for (let i=0; i<duration*10; i++) {
    signal.throwIfAborted();
    drawFrame(ctx, story, sheet, i/10);
    gif.frame(ctx.getImageData(0, 0, canvas.width, canvas.height).data, 10);
    progress((i+1)/(duration*10));
    // 每两帧交回主线程，允许取消以及关闭对话框。
    if (i%2 === 1) await new Promise(resolve => setTimeout(resolve, 0));
  }
  return {blob:gif.finish(), ext:'gif'};
}

export function videoFormats(sound) {
  if (!globalThis.MediaRecorder?.isTypeSupported || !HTMLCanvasElement.prototype.captureStream) return [];
  return [
    'video/mp4;codecs=avc1.42E028' + (sound ? ',mp4a.40.2' : ''),
    'video/mp4',
    'video/webm;codecs=vp9' + (sound ? ',opus' : ''),
    'video/webm;codecs=vp8' + (sound ? ',opus' : ''),
  ].filter(type => MediaRecorder.isTypeSupported(type));
}

// 音源仅为仓库内的原创配乐。不需要麦克风、系统录屏或用户授权。
export function soundtrack() {
  let context, buffer, source;
  function stop() { source?.stop(); source?.disconnect(); source = null; }
  return {
    async load() {
      context ||= new AudioContext({sampleRate:48000});
      await context.resume();
      if (!buffer) {
        const response = await fetch(new URL('./recap.mp3', import.meta.url));
        if (!response.ok) throw Error('未找到配乐');
        buffer = await context.decodeAudioData(await response.arrayBuffer());
      }
    },
    get buffer() { return buffer; },
    stream() { return context.createMediaStreamDestination(); },
    play(offset, destination) {
      stop();
      source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(destination || context.destination);
      source.start(0, offset);
    },
    stop,
    close() { stop(); context?.close(); },
  };
}

// MediaRecorder 按墙钟时间录制。标签页被挂起时不能继续计时，否则会导出长时间静止的画面。
export async function recordVideo(canvas, render, music, signal, progress) {
  const stream = canvas.captureStream(30);
  try {
    const destination = music?.stream();
    if (destination) stream.addTrack(destination.stream.getAudioTracks()[0]);
    for (const mimeType of videoFormats(!!music)) {
      signal.throwIfAborted();
      let recorder;
      try {
        recorder = new MediaRecorder(stream, {mimeType, videoBitsPerSecond: 6000000});
        const chunks = [];
        const complete = new Promise((resolve, reject) => {
          recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
          recorder.onstop = resolve;
          recorder.onerror = e => reject(e.error || Error('编码器不可用'));
        });
        render(0);
        recorder.start();
        music?.play(0, destination);
        const start = performance.now();
        let frame, last = 0, stalled = false;
        function step() {
          const t = Math.min(duration, (performance.now()-start)/1000);
          if (t - last > .5) { stalled = true; cancel(); return; }
          last = t;
          render(t); progress(t/duration);
          if (t < duration) frame = requestAnimationFrame(step);
          else cancel();
        }
        function cancel() {
          cancelAnimationFrame(frame);
          if (recorder.state !== 'inactive') recorder.stop();
        }
        signal.addEventListener('abort', cancel, {once:true});
        try { step(); await complete; }
        finally {
          signal.removeEventListener('abort', cancel);
          cancel(); music?.stop();
        }
        signal.throwIfAborted();
        if (stalled || !chunks.length) continue;
        const type = (chunks[0].type || mimeType).split(';')[0];
        return {blob:new Blob(chunks, {type}), ext:type === 'video/mp4' ? 'mp4' : 'webm'};
      } catch (error) {
        signal.throwIfAborted();
        // 部分系统声明支持某个编码器，但启动时才发现不可用。
        if (recorder?.state === 'recording') recorder.stop();
      }
    }
    throw Error('当前浏览器无法录制视频，请尝试 GIF 或使用新版 Chrome / Edge。');
  } finally {
    music?.stop();
    for (const track of stream.getTracks()) track.stop();
  }
}
