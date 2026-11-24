// Compute once so report and share always request the same target timezone.
export const browserTimezone = (() => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Shanghai'; }
  catch { return 'Asia/Shanghai'; }
})();
export const timezoneQuery = '?tz=' + encodeURIComponent(browserTimezone);
