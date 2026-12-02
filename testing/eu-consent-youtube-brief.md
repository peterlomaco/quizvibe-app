# Legal review brief — embedded YouTube player: data collection, device storage, consent

**Prepared for:** a targeted legal review (EU / Sweden).
**Status:** open compliance item.
**App:** QuizVibe iOS (LoMaCo AB, data controller). Users are 15+, primarily in Sweden.

## 1. How the player is embedded (verified in code and the Build 45 IPA)
- Quiz questions play a YouTube video clip inside the app, using Google's **YouTube IFrame Player API** in an iOS **WKWebView**.
- The WebView loads a page generated inside the app. Its base URL is `https://se.quizvibe.app/`; nothing is hosted there. The base URL only identifies the app to YouTube through the HTTP Referer, as YouTube's API terms require.
- That page loads YouTube's script from `https://www.youtube.com/iframe_api`. The script then loads YouTube's player code from `www.youtube.com`, which creates the video iframe.
- Which video host is used:
  - **Build 45 as submitted:** the iframe is the **standard** embed, `https://www.youtube.com/embed/<id>`.
  - **S8 (tested on STAGING, not yet released):** the iframe is the **privacy-enhanced** embed, `https://www.youtube-nocookie.com/embed/<id>`. A standard embed is technically blocked from loading.
- **Storage:** the WebView uses iOS's default, **persistent** website data store. It belongs to QuizVibe only and is not shared with Safari or other apps, and it survives app restarts until the app is deleted. Private ("incognito") mode is not used.
- **Autoplay:** playback starts **automatically** when a question appears, with no tap.
  - Google's player documentation: with autoplay, "playback data collection and sharing will therefore occur upon page load".
- **Pre-warming:** on the pre-game screen ("Get Ready"), before any clip plays, the app opens network connections to `www.youtube.com`, `s.ytimg.com` and `i.ytimg.com` and downloads `iframe_api`. This happens without the user starting a video.
- **Availability check:** before each game, the device asks `https://www.youtube.com/oembed?url=…` whether each planned clip still exists. This is an ordinary app network request, outside the WebView, and sends the IP address and video ID.
- **Ads:** YouTube may show in-stream ads inside embedded videos. The app neither inserts nor blocks ads; YouTube's terms forbid blocking them.
  - With privacy-enhanced mode, Google states that views are not used to personalise ads and any ads shown are non-personalised.

## 2. What Google receives or may store
- **Received:** IP address, device and browser information, the Referer (the app's bundle identifier), the video ID, and playback events.
- **Stored on the device by Google's code** (cookies, localStorage, other storage in the WKWebView): **not documented by Google for privacy-enhanced mode.**
  - Third-party analyses report that the privacy-enhanced embed still writes an identifier (`yt-remote-device-id`) to localStorage.
  - An older version of Google's help text said YouTube "may still set cookies" once the player is clicked.
  - Not verified on our devices yet; device test Y19 needs a Mac with Safari Web Inspector.
- QuizVibe sends Google no account data, and receives or stores no YouTube user data.
- Google's own use of the data (analytics, abuse prevention, ads) is governed by the Google Privacy Policy and can't be verified by us.

## 3. Current disclosure and consent
- **No consent prompt** exists before YouTube playback or before pre-warming.
- **Terms §7.1:** use of clips is governed by the YouTube Terms of Service, with a link.
- **Privacy Policy:** the published version describes YouTube and Google cookies but needs updating. A revised text is prepared and not published.
- **Google:** its player documentation says EEA users fall under Google's **EU User Consent Policy**.

## 4. Questions for counsel
1. Does storing or reading information on the user's device by the embedded player (cookies, localStorage), through code QuizVibe loads, need prior consent under ePrivacy Directive art. 5(3) as implemented in Sweden (LEK 9 kap. 28 §)? Or does the "strictly necessary for a service explicitly requested by the user" exemption apply to playing quiz clips? Does the answer differ between the standard and the privacy-enhanced embed?
2. Is LoMaCo AB a **joint controller** with Google for the collection and transmission triggered when the embed loads (cf. CJEU C-40/17 *Fashion ID*), and what does that require (an art. 26 arrangement, information duties)?
3. Does Google's **EU User Consent Policy** apply to a YouTube IFrame embed inside an app, and if so what must we implement?
4. Are **autoplay** and **pre-warming** (both before any user action) acceptable without consent, or should playback or pre-warming wait for consent or a tap?
5. Is disclosure in the Privacy Policy sufficient, or is an in-app notice or consent required? Are there special considerations for users aged 15–16?

## 5. Technical options (for evaluation, not decided)

| Option | Effect | Delivery |
|---|---|---|
| (a) Consent prompt before first YouTube use; no YouTube questions without consent | Prior consent | App JS (OTA-capable) |
| (b) Remove pre-warming, or run it only after consent | No YouTube contact before a clip | App JS |
| (c) Tap-to-play instead of autoplay | No player load without a user action; worse game flow | App JS |
| (d) `incognito` WebView (non-persistent store) | Limits storage persistence beyond the session; doesn't stop storage during it | App JS |
| (e) Privacy-enhanced mode (S8) | Non-personalised ads per Google; doesn't by itself remove device storage | Done on STAGING |
