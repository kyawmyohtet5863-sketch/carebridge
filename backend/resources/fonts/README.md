# Fonts embedded in report PDFs

| File | Font | Licence | Source |
| --- | --- | --- | --- |
| `NotoSansMyanmar-Variable.ttf` | Noto Sans Myanmar (variable: width, weight) | SIL Open Font License 1.1 ([OFL-NotoSansMyanmar.txt](OFL-NotoSansMyanmar.txt)) | [google/fonts `ofl/notosansmyanmar`](https://github.com/google/fonts/tree/main/ofl/notosansmyanmar), file `NotoSansMyanmar[wdth,wght].ttf`, sha256 `7abbbfbe2514105d7ce94937aee3feb2ba89b73a256c8b77b5866bd9b83e32ec` |

The planning report (v1.1, section 7) asks for fonts with correct Myanmar shaping embedded in PDFs. The PDF service (Chromium) shapes the text; this file makes the result the same on every server instead of depending on the fonts installed there. Zawgyi-encoded fonts are not supported.
