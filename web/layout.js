const desktop = matchMedia('(min-width: 1024px)');
const preview = new URLSearchParams(location.search).has('layout-preview');
function applyLayout() { document.body.dataset.layout = desktop.matches ? 'pc' : 'phone'; }
applyLayout();
if (preview) {
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = './preview.css';
  document.head.append(css);
  await import('./preview.js');
} else {
  desktop.addEventListener('change', applyLayout);
}
