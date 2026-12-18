// 报告与分享只转发相同的周期参数，布局预览和场景编号留在页面内。
export const browserTimezone = (() => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Shanghai'; }
  catch { return 'Asia/Shanghai'; }
})();
const query = new URLSearchParams({ tz: browserTimezone });
const page = new URLSearchParams(globalThis.location?.search);
for (const key of ['period', 'year', 'archive']) {
  for (const value of page.getAll(key)) query.append(key, value);
}
export const timezoneQuery = '?' + query.toString();
export const archiveId = page.get('archive');
export const periodSelected = ['period', 'year', 'archive'].some(key => page.has(key));
export function periodUrl(params) {
  const url = new URL(location.href);
  url.hash = '';
  for (const key of ['period', 'year', 'archive']) url.searchParams.delete(key);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return url.href;
}
