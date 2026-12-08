# quizvibe.se — how to run the website

Folders starting with `_` are not published by Jekyll, so nothing in `docs/_tools/` is visible on quizvibe.se.

## Where things live

| What | File |
|---|---|
| All landing-page text (English) | `docs/_data/i18n/en.yml` |
| Links, contact details and on/off switches | `docs/_config.yml` → `quizvibe:` |
| Landing-page layout | `docs/_layouts/home.html` (page: `docs/index.html`) |
| Info and legal page layout | `docs/_layouts/default.html` |
| Shared `<head>` metadata and footer | `docs/_includes/head-meta.html`, `docs/_includes/site-footer.html` |
| Styles | `docs/assets/css/quizvibe.css` (all pages), `docs/assets/css/home.css` (landing page) |
| App Store images (web copies) | `docs/assets/store/` |
| Share image (Open Graph, 1200×630) | `docs/assets/og/quizvibe-og.png` |
| Apple's App Store badge (unmodified) | `docs/assets/badges/app-store-badge-en.svg` |

## Switches in `_config.yml`

All are off by default. Change, commit, merge to master: GitHub Pages rebuilds in about a minute.

- **Campaign banner**: `promo_banner.enabled: true` + `text` (+ optional `link`, `link_label`). `until: "YYYY-MM-DD"` hides it after that date, but only when the site is rebuilt (the next push to master), so set it to the last day and remove it afterwards.
- **Promotional video**: put the MP4 in `docs/assets/video/` (keep it under ~20 MB; H.264, 1080p or lower), set `promo_video: /assets/video/<file>.mp4` and optionally `promo_poster`. Empty = the section does not exist in the HTML.
- **Premium price**: `premium_price: "SEK 49 / month"`. Empty = no price anywhere. Only set it once paid subscriptions are approved and live.

## Updating the App Store images

1. Put the nine PNGs (`QuizVibe_01_…` to `QuizVibe_09_…`) in one folder. The script finds them by their number.
2. From the repo root:
   ```
   SHARP_DIR=<path to quizvibe-app>/backend node docs/_tools/build-images.mjs "<folder>"
   ```
   It writes WebP copies at 480, 720 and 960 px wide (aspect ratio kept, never cropped), the share image and the 180 px app icon. The PNG originals are not committed.

## Adding a language

1. Copy `docs/_data/i18n/en.yml` to e.g. `sv.yml` and translate.
2. Add `docs/sv/index.html` with `layout: home` and `lang: sv`.
3. Add the matching `hreflang` link in `_layouts/home.html`.

Legal pages stay in English unless translated separately.

## Local preview

Needs Docker Desktop. From the repo root:

```
docker run --rm -p 4000:4000 -v "<repo>/docs:/srv/jekyll" jekyll/jekyll:pages jekyll serve --host 0.0.0.0 --force_polling --destination /tmp/_site
```

Open http://localhost:4000. Changes to `_config.yml` need a restart.
