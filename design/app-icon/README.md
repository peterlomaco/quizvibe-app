# QuizVibe app icon

`assets/images/icon.png` is generated from the Brand Master mark by `render-app-icon.cjs`.

| Setting | Value |
|---|---|
| Approved | Icon A, Peter 2026-12-01 (Phase D gate G1b) |
| Source | `design/brand/quizvibe-mark.svg` — mark v2, metallic gold; paths unchanged |
| Output | 1024 × 1024 PNG, sRGB, no alpha |
| Mark | 600 px high, centred |
| Background | flat navy `#0B1220`, full-bleed (iOS applies the corner mask) |

Rebuild (repo root, needs `backend/node_modules`):

```powershell
node design/app-icon/render-app-icon.cjs
```

Changing any value needs a new approval. The icon is part of the iOS binary and the runtime fingerprint, so a new icon always needs a new native build; it can never ship by OTA.
