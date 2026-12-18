# Self-hosted fonts

- Manrope variable: https://github.com/google/fonts/tree/main/ofl/manrope
- Noto Sans SC variable: https://github.com/google/fonts/tree/main/ofl/notosanssc

Downloaded from Google Fonts source on 2026-11-20, losslessly converted from TTF to WOFF2 using fontTools. Both families retain complete character coverage, including editable Chinese text. No copy-specific text subset is used. Both are distributed under SIL Open Font License 1.1; complete licenses are included alongside the files.

CSS family names are Manrope and FriNight Sans (an application CSS alias for Noto Sans SC). Font files keep their original internal family names.

页面数字使用 Manrope，中文优先使用设备字体。系统字体缺字时，浏览器可以从本机加载完整的 FriNight Sans。PNG、GIF 和视频导出显式调用 `document.fonts.load` 并等待 `document.fonts.ready`，因此仍使用相同的完整字库，不依赖外部字体服务。
