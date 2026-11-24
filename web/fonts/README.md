# Self-hosted fonts

- Manrope variable: https://github.com/google/fonts/tree/main/ofl/manrope
- Noto Sans SC variable: https://github.com/google/fonts/tree/main/ofl/notosanssc

Downloaded from Google Fonts source on 2026-11-20, losslessly converted from TTF to WOFF2 using fontTools. Both families retain complete character coverage, including editable Chinese text. No copy-specific text subset is used. Both are distributed under SIL Open Font License 1.1; complete licenses are included alongside the files.

CSS family names are Manrope and FriNight Sans (an application CSS alias for Noto Sans SC). Font files keep their original internal family names.

All fonts are served locally. Canvas export should explicitly load the needed family and weight through document.fonts.load, then await document.fonts.ready.
