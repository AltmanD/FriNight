import { storyboard, loadArtwork, drawFrame, duration } from './recap.js';
import { encodeGif, videoFormats, recordVideo, soundtrack } from './recap-export.js';

export async function mountPlayer(dialog, data, wish, style) {
  let story = storyboard(data, wish, style.brand, style.theme);
  const [sheet, mp4] = await Promise.all([loadArtwork(), import('./recap-mp4.js').catch(() => null)]);
  const silentMp4 = await mp4?.supportsMp4(false);
  const audioMp4 = silentMp4 && await mp4.supportsMp4(true);
  if (!dialog.open) return;
  const find = selector => dialog.querySelector(selector);
  const preview = find('.share-preview');
  const image = find('.share-preview img');
  const photos = find('.share-actions');
  const signature = find('.share-signature input');
  const canvas = document.createElement('canvas');
  canvas.width = 1080; canvas.height = 1920;
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label', [...story.scenes.map(s => s.join(' ')), story.persona, story.wish].join('。'));
  const ctx = canvas.getContext('2d', {alpha:false});
  function draw(t) { drawFrame(ctx, story, sheet, t); }
  draw(0);
  preview.append(canvas);
  const modes = document.createElement('div');
  modes.className = 'share-modes';
  modes.innerHTML = `<button type="button" aria-pressed="true">动画${style.annual ? '年报' : '周报'}</button><button type="button" aria-pressed="false">分享图</button>`;
  find('.share-header').after(modes);
  const [animation, photo] = modes.children;
  const panel = document.createElement('div');
  panel.className = 'recap-panel';
  panel.innerHTML = `
    <div class="recap-controls">
      <button type="button" class="play">播放</button>
      <input aria-label="动画进度（秒）" type="range" min="0" max="${duration}" step="0.1" value="0">
      <span class="recap-time"></span>
      <button type="button" class="music" aria-pressed="false">配乐关</button>
    </div>
    <div class="recap-actions">
      <button type="button" class="button button-primary video">下载视频</button>
      <button type="button" class="button button-secondary gif">下载 GIF</button>
      <button type="button" class="button button-secondary cancel" hidden>取消生成</button>
    </div>
    <p class="recap-message" role="status"></p>
    <a class="recap-save" hidden></a>`;
  photos.before(panel);
  const video = find('.video'), gif = find('.gif'), cancel = find('.cancel');
  const play = find('.play'), music = find('.music'), slider = find('input[type=range]');
  const time = find('.recap-time'), message = find('.recap-message'), save = find('.recap-save');
  music.title = '开关预览和视频配乐，GIF 始终无声';
  const track = soundtrack();
  let frame, position = 0, playing = false, sound = false, exporting, fileURL;
  function update(t) {
    position = t; draw(t);
    slider.value = t;
    time.textContent = `${String(Math.floor(t)).padStart(2,'0')} / ${duration}s`;
  }
  function pause() {
    playing = false; cancelAnimationFrame(frame); track.stop();
    play.textContent = position >= duration ? '重播' : '播放';
  }
  function start() {
    if (position >= duration) position = 0;
    const startTime = performance.now() - position * 1000;
    if (sound) track.play(position);
    playing = true; play.textContent = '暂停';
    function tick() {
      update(Math.min(duration, (performance.now()-startTime)/1000));
      if (position >= duration) pause();
      else frame = requestAnimationFrame(tick);
    }
    tick();
  }
  function mode(animated) {
    pause();
    animation.setAttribute('aria-pressed', String(animated));
    photo.setAttribute('aria-pressed', String(!animated));
    image.hidden = photos.hidden = animated;
    canvas.hidden = panel.hidden = !animated;
    if (animated && !matchMedia('(prefers-reduced-motion: reduce)').matches) start();
  }
  const useMp4 = () => sound ? audioMp4 : silentMp4;
  function format() {
    const first = useMp4() ? 'video/mp4' : videoFormats(sound)[0];
    video.disabled = !first;
    video.textContent = first ? '下载 ' + (first.startsWith('video/mp4') ? 'MP4' : 'WebM') : '不支持视频';
  }
  function discard() {
    if (fileURL) URL.revokeObjectURL(fileURL);
    fileURL = null; save.hidden = true; save.removeAttribute('href');
  }
  function busy(on) {
    for (const control of [animation, photo, play, music, slider, signature, ...dialog.querySelectorAll('[data-theme]')]) control.disabled = on;
    video.hidden = gif.hidden = on; cancel.hidden = !on;
  }
  async function generate(isVideo) {
    pause(); discard(); busy(true);
    exporting = new AbortController();
    const {signal} = exporting;
    const progress = ratio => {
      message.textContent = `正在生成${isVideo ? '视频' : '动图'} ${Math.floor(ratio*100)}%${isVideo ? ' · 请保持页面可见' : ''}`;
    };
    try {
      progress(0);
      if (isVideo && sound) await track.load();
      signal.throwIfAborted();
      let result;
      if (!isVideo) result = await encodeGif(story, sheet, signal, progress);
      else if (useMp4()) {
        try { result = await mp4.encodeMp4(canvas, update, sound ? track.buffer : null, signal, progress); }
        catch (error) {
          signal.throwIfAborted();
          if (!videoFormats(sound).length) throw error;
        }
      }
      if (!result) result = await recordVideo(canvas, update, sound ? track : null, signal, progress);
      const {blob, ext} = result;
      signal.throwIfAborted();
      if (isVideo) update(duration);
      fileURL = URL.createObjectURL(blob);
      save.download = `${style.fileStem}.${ext}`;
      save.href = fileURL;
      save.textContent = `再次下载 ${ext.toUpperCase()}`;
      save.hidden = false;
      message.textContent = '已生成，若未开始下载，请点击下方链接。';
      save.click();
    } catch (error) {
      message.textContent = signal.aborted ? signal.reason : error.message || '生成失败，请重试。';
    } finally {
      exporting = null; busy(false); pause();
    }
  }
  animation.onclick = () => mode(true);
  photo.onclick = () => mode(false);
  play.onclick = () => playing ? pause() : start();
  slider.oninput = () => { update(Number(slider.value)); pause(); };
  music.hidden = !globalThis.AudioContext;
  music.onclick = async () => {
    if (sound) { track.stop(); sound = false; }
    else {
      music.disabled = video.disabled = gif.disabled = true;
      try {
        await track.load();
        if (!dialog.open) return;
        sound = true;
        if (playing) track.play(position);
        else if (!panel.hidden) start();
      } catch {
        sound = false;
        message.textContent = '配乐不可用，仍可导出无声视频。';
      } finally { music.disabled = gif.disabled = false; }
    }
    music.setAttribute('aria-pressed', String(sound));
    music.textContent = sound ? '配乐开' : '配乐关';
    format();
  };
  video.onclick = () => generate(true);
  gif.onclick = () => generate(false);
  cancel.onclick = () => exporting?.abort('已取消生成。');
  const visibility = () => {
    if (!document.hidden) return;
    if (playing) pause();
    exporting?.abort('页面已切到后台，生成已取消，请重试。');
  };
  document.addEventListener('visibilitychange', visibility);
  dialog.addEventListener('close', () => {
    exporting?.abort('已取消生成。');
    pause(); track.close(); discard();
    document.removeEventListener('visibilitychange', visibility);
  }, {once:true});
  update(0); format(); mode(true);
  return nextStyle => {
    style = nextStyle;
    story = storyboard(data, wish, style.brand, style.theme);
    discard();
    message.textContent = '';
    draw(position);
  };
}
