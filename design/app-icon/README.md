# QuizVibe app icon and launch screen

`assets/images/icon.png` and `assets/images/splash-icon.png` are generated from the Brand Master mark by `render-app-icon.cjs`.

| | App icon (`icon.png`) | Launch screen (`splash-icon.png`) |
|---|---|---|
| Approved | Icon A, Peter 2026-12-01 (Phase D gate G1b) | Peter 2026-12-01 (Phase D plan rev 3) |
| Source | `design/brand/quizvibe-mark.svg` — mark v2, metallic gold; paths unchanged | same |
| Output | 1024 × 1024 PNG, sRGB, **no alpha** | 1024 × 1024 PNG, **transparent** background |
| Mark | 600 px high, centred | 600 px high, centred |
| Background | flat navy `#0B1220` in the image, full-bleed (iOS applies the corner mask) | navy `#0B1220` from the `expo-splash-screen` config in `app.json` (`imageWidth` 200 pt, `contain`, light + dark) |

Rebuild (repo root, needs `backend/node_modules`):

```powershell
node design/app-icon/render-app-icon.cjs
```

Changing any value needs a new approval. Both images are part of the iOS binary and the runtime fingerprint, so a change always needs a new native build; it can never ship by OTA.
