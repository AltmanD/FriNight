// Temporary preview controls; share export does not read this state.
const body = document.body;
const desktop = matchMedia('(min-width: 1024px)');
let mode = 'auto';
try { const stored = sessionStorage.getItem('frinight.preview.layout'); if (['auto','phone','pc'].includes(stored)) mode = stored; } catch {}
const toolbar = document.createElement('div');
toolbar.className = 'layout-preview';
toolbar.setAttribute('role', 'group');
toolbar.setAttribute('aria-label', '临时布局预览');
toolbar.innerHTML = '<span class="preview-label">临时预览</span><button type="button" data-preview-mode="auto">自动</button><button type="button" data-preview-mode="phone">手机</button><button type="button" data-preview-mode="pc">PC</button>';
body.append(toolbar);
let frame;
function apply() {
 const scene = document.querySelector('.scene.is-current')?.id;
 body.dataset.layout = mode === 'auto' ? (desktop.matches ? 'pc' : 'phone') : mode;
 body.dataset.previewMode = mode;
 body.dataset.previewScaled = String(mode === 'pc' && !desktop.matches);
 const scale = Math.max(.1, Math.min((innerWidth - 24)/1280, (innerHeight - 98)/820, 1));
 body.style.setProperty('--preview-scale', String(scale));
 body.style.setProperty('--preview-pc-width', 1280 * scale + 'px');
 body.style.setProperty('--preview-pc-height', 820 * scale + 'px');
 toolbar.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.previewMode === mode)));
 cancelAnimationFrame(frame);
 frame = requestAnimationFrame(() => {
  const target = scene && document.getElementById(scene);
  if (target) document.getElementById('story').scrollTo({top:target.offsetTop, behavior:'instant'});
 });
}
toolbar.addEventListener('click', event => {
 const button = event.target.closest('button[data-preview-mode]');
 if (!button) return;
 mode = button.dataset.previewMode;
 try { sessionStorage.setItem('frinight.preview.layout', mode); } catch {}
 apply();
});
window.addEventListener('resize', apply);
apply();
