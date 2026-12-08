# quizvibe.se landing page — verification report

Branch `site/marketing-v1`, based on master `05b7e27`. Checked 2026-12-08 (first review round and design refinements) against a local GitHub Pages build (Docker image `jekyll/jekyll:pages`, github-pages 232, Jekyll 3.10.0). Not merged, not published.

## 1. Scope

- Only `docs/` changed. No app code, backend, Supabase, OTA or master changes.
- `docs/index.md` was replaced by `docs/index.html` (same URL `/`).
- Legal and info page text is untouched.

## 2. URLs that must keep working

All return 200 in the local build:

`/`, `/support/`, `/legal/`, `/legal/privacy/`, `/legal/terms/`, `/about/`, `/contact/`, `/email-confirmed.html`, `/assets/brand/quizvibe-logo-email.png` (email template), `/quizvibe-logo.png`, `/assets/brand/quizvibe-mark.svg`, `/assets/brand/quizvibe-logo.svg`, `/assets/brand/quizvibe-wordmark.svg`, `/assets/css/quizvibe.css`, `/CNAME`.

New: `/sitemap.xml`, `/robots.txt`, `/assets/og/quizvibe-og.png`.

## 3. Legal and info pages compared with live quizvibe.se

The `<main>` content of each page was compared with the live site (whitespace normalised):

| Page | Result |
|---|---|
| `/legal/` | identical |
| `/legal/privacy/` | identical |
| `/legal/terms/` | identical |
| `/support/` | identical |
| `/about/` | identical |
| `/contact/` | identical |
| `/email-confirmed.html` | byte-identical (only Windows line endings differ in the checkout) |

Only the shared footer (more links, Instagram, trademark note) and the `<head>` metadata changed on these pages.

## 4. Links

- 31 internal links and image sources crawled from the home, legal and info pages: all resolve. A few image requests were reset by the local dev server under parallel load and returned 200 on retry.
- App Store: `https://apps.apple.com/se/app/quizvibe/id6772559846` → 200. The generic `https://apps.apple.com/app/id6772559846` returns **404**, because the app is only in the Swedish storefront. The site uses the Swedish link.
- Instagram `https://www.instagram.com/quizvibeapp/` → 200.
- The production build contains no `localhost` or `0.0.0.0` URLs; canonical, Open Graph and sitemap URLs all use `https://quizvibe.se/`.

## 5. Switches

| Build | Video | Price | Banner |
|---|---|---|---|
| Default config | absent | absent | absent |
| Test config with all three on | shown | shown | shown |
| Banner with `until: 2020-01-01` | — | — | absent |

`docs/_tools/` and the internal docs (FIFA, licence audits, App Store listing) are not in the build output.

## 5b. Design refinements (Peter's review, 2026-12-08)

| Area | Change |
|---|---|
| Hero | "The party game you always have in your pocket. Music and film/TV quizzes for friends, family — or just you." (also in the page description) |
| Explore the app | "One app. Countless ways to play." No "game night" wording remains anywhere on the page. |
| Play your way | "Play anywhere life happens." Lead, tiles and image unchanged. |
| Instagram | "New questions. New features. New ways to play. Follow us on Instagram." Section is shorter and has a thin divider above it. |
| Partnerships | Intro replaced with the approved text; four categories unchanged. |
| Spacing | Section spacing reduced (phone 72 → 56 px, desktop 104 → 84 px), shorter heading gaps, smaller hero padding. |
| Phones | Feature and partnership cards show the icon beside the title, so each card is about a third shorter. Phone images are slightly smaller (60–66 % of the screen width instead of 64–72 %) so text and image share the screen. |
| Header | Less transparent with a soft shadow, so it stays readable over images. |
| Mobile menu | New menu button next to Download (native `<details>`, works without JavaScript) with Discover, The app, Premium, Partners. It closes after a tap. |
| Anchors | Every section heading lands below the sticky header (mobile: header ends at 63 px, headings at 151–153 px; desktop: header 59 px, headings 118–180 px). |

The App Store artwork is unchanged.

## 6. Responsive check

Checked in the in-app browser at 375 × 812 (mobile), 768 × 1024 (tablet) and 1280 × 800 (desktop), and with headless Edge at 390 × 844 (iPhone size, 2× pixels). The phone screenshots are in `qv-site/_review/mobile/` (not committed):

- No horizontal scrolling at any width.
- The gallery swipes on touch and scrolls with the arrows on desktop; arrows are hidden on mobile and without JavaScript.
- The plans table fits at 375 px.
- Every App Store image keeps its exact proportions (height/width 2.174 = 2622/1206).
- Smallest text on the page: 11 px (the "FREE" tag); body text 15–18 px. App Store badges are 56 px high.
- The gallery swipes on a touch viewport (scrolled two images along in the test).

### Widths 375, 393, 430 and 768 px

Checked with headless Edge through the Wi-Fi address (`http://192.168.0.214:4000/`), 2× pixels, touch enabled. Screenshots of the top and the Premium table per width are in `qv-site/_review/widths/` (not committed).

| Check | 375 | 393 | 430 | 768 |
|---|---|---|---|---|
| No sideways scrolling (page width = screen width) | ✓ | ✓ | ✓ | ✓ |
| Premium table fits, no clipped cells | 335 px ✓ | 353 px ✓ | 390 px ✓ | 704 px ✓ |
| All 14 App Store images keep 1206 × 2622 proportions | ✓ | ✓ | ✓ | ✓ |
| App Store badge (56 px) visible without scrolling | ✓ | ✓ | ✓ | ✓ |
| Hero image starts below the sticky header | ✓ | ✓ | ✓ | ✓ |
| Download button in header (105 × 38 px) + menu button | ✓ | ✓ | ✓ | ✓ |
| Gallery swipes | ✓ | ✓ | ✓ | ✓ |
| Menu jump to Premium: heading below header (63 px) | 152 px ✓ | 153 px ✓ | 152 px ✓ | 152 px ✓ |

The only element wider than the screen is the decorative glow behind the hero image; the hero section clips it, so it never causes scrolling. Smallest text is 11 px (the "FREE" tag); all other text is 13 px or larger. At 768 px (iPad portrait) the phone menu is used; the full section links appear from 900 px.

### Preview on a real iPhone (local network only)

- The preview server listens only on `127.0.0.1:4000` (this PC) and `192.168.0.214:4000` (the PC's Wi-Fi address). It no longer listens on IPv6, because the PC has public IPv6 addresses (`2001:9b1:…`) that could otherwise be reachable from the internet. Checked: the IPv6 address no longer answers; the two IPv4 addresses do.
- 192.168.0.214 is a private address. It can only be reached from devices on the same network unless the router forwards the port, and Docker does not set up port forwarding on the router.
- No tunnel or external service is used.
- Whether the iPhone can actually connect depends on the Norton firewall (Wi-Fi "Familia2026" is marked as a Public network in Windows) and on the router allowing devices to talk to each other. This can only be tested from the phone.
- On the preview, metadata such as the canonical link points at `http://0.0.0.0:4000/`. That is the local Jekyll server's own address; every link and image uses relative paths. The production build uses `https://quizvibe.se/` (section 4).

## 7. Lighthouse (local server, no gzip/CDN)

| Page | Performance | Accessibility | Best practices | SEO |
|---|---|---|---|---|
| Home, mobile | 100 | 100 | 100 | 100 |
| Home, desktop | 62–100 | 100 | 100 | 100 |
| Privacy, mobile | 100 | 100 | 100 | 100 |

- Home on mobile: LCP 1.8 s, CLS 0, total blocking time 0 ms.
- Desktop: three of five runs scored 100 with 0 ms blocking time; two scored 62–67 with time the browser could not attribute to the page (no script runs). The same CSS scored 100 when re-run, so the low runs are measurement noise on this PC.
- Performance varies between runs on this PC because of the dev server and headless browser. The page has almost no JavaScript; remaining blocking time is paint work, not script. GitHub Pages adds gzip and a CDN, so expect the same or better there. Re-measure after publishing.
- Accessibility is now 100 on both; the earlier "partially obscured" flag on the footer Instagram link no longer appears.

## 8. Feature claims and where they were checked

| Claim on the site | Checked against |
|---|---|
| 1,000+ music and film/TV questions | Release commit `d12318a` (1.0.1/45) export: 1,015 playable base-pool items (884 songs + 131 film/TV), 1,259 including package-only songs. Sport events and Hints items are not counted. |
| New questions added regularly | Content commits after release (`b801a34`, `40f8227`) |
| Solo, 1 by 1 (one phone), All at Once (own phones) | Modes in 1.0.1; Multiplayer v2 live in PROD since 2026-12-01 |
| Era, rounds, answer time, mix | Lobby Quiz Tuning + Quiz Mixer |
| Assistance level + personal HCP | Profile settings; HCP is per player |
| YouTube clips play in the app; Spotify DJ mode plays the track in the player's own Spotify app | YouTube player in quiz; Spotify via deep link only (no Spotify API, no partnership) |
| Results, re-match, marathon tables | Final Leaderboard + Player history (registered users) |
| Head-to-head: same questions, own pace, in one go or a few at a time, 48 hours, best score wins, account needed | `remote_matches` deadline 48 h; Save & Exit resumes at the first unanswered question; winner by points, then average time; users-only |
| Start as a guest, no account needed | Home "Start Game as Guest" |
| Basic vs Premium table | `FREE_CREDITS_DAILY_CAP = 4`; 20 rounds in All at Once and H2H with Premium; 12 players only in All at Once with Premium; Extra Host packages included in Premium |
| Free to download, free to play | App Store listing (free) |

Not stated on the site: any price, testimonials, ratings, download numbers, partnership with Spotify or YouTube, or per-player age-adjusted questions in every mode.

## 9. Images

- All nine App Store images from `…\App store\Skärmbilder\LIVE` (1206 × 2622): `01_Hero_v1`, `02_Party_v1`, `03_ASC`, `04_ASC`, `05_Remote_v3`, `06_ASC`, `07_ASC`, `08_Customization_v1`, `09_Rematch_v1`.
- Scaled only (480/720/960 px wide WebP, 43–178 KB each), never cropped or edited. Shown with rounded corners and a thin gold edge, with full content visible.
- Image 07 shows Rock, Soft Love and Dansband tiles. The artwork is unchanged; the page text doesn't name packages.

## 10. Before publishing

1. Peter's review and approval of the preview.
2. Merge `site/marketing-v1` into master (only `docs/` changes, so `git diff v1.0.1 master -- . ':!docs'` stays empty).
3. After GitHub Pages has built, check:
   - quizvibe.se and the must-keep URLs return 200;
   - the share preview of `https://quizvibe.se/` shows the image (e.g. paste the link in a chat);
   - Lighthouse on the live URL.
