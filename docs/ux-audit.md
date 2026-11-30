# UX audit: the complete trainer flow (30 Nov 2026)

How it was done: walked the whole flow on an emulated iPhone 15 (Playwright e2e with screenshots, `SHOTS=1 pnpm --filter web e2e`), reviewed every screen and its code, and checked it against current platform behaviour and UX research (sources below). Flow: Welcome → sign up → code → Home → New Reel → exercise card → (first time: how to film) → upload → free check → Check and choose → Make my Reel → making → done.

## Fixed in this pass

| # | Problem | Fix |
|---|---|---|
| 1 | The install sheet covered the Welcome screen and Home before the trainer had seen any value. | Shown only after the first finished Reel (D55). The in-app-browser warning (Instagram/TikTok bio links) still appears at once on any page, because login and uploads break there. |
| 2 | iOS 26 moved Share behind "•••" in Safari's compact tab bar, so our install steps were wrong for new iPhones. | Step 1 now says "Don't see it? Tap ••• first". |
| 3 | Share on the Done screen fetched the video after the tap; iOS rejects `share()` once the tap's activation has expired, so sharing could silently fail on large files. | The Reel is fetched when the screen opens, and **Post to Instagram** copies the caption, then opens the share sheet straight from the tap (D56). |
| 4 | Picking a video from Photos on iOS can take seconds (iOS prepares or converts it) with no feedback, so it looked broken. | "Getting your video ready…" shows as soon as the picker closes, until the file arrives (or the picker is cancelled). |
| 5 | iPhone HEVC/.mov files sometimes arrive with an empty MIME type and were rejected. | Accept any `video/*` or .mp4/.mov/.m4v; the worker converts everything anyway. |
| 6 | The upload showed only a percentage. For waits over 10 s people need an estimate. | Shows "24 of 48 MB · about 20 s left", plus "Switching apps pauses it" (iOS suspends a backgrounded page; Chrome on Android freezes it after 1 minute). |
| 7 | On Check and choose the live preview scrolls out of view while you change muscles or pauses, so the update went unseen. | A mini preview sits in the sticky "Make my Reel" bar, breathes while updating, and taps back to the big one. |
| 8 | Captions had 6–8 hashtags; Instagram now allows 5 per post and favours specific tags. | 3–5 specific tags, keyword (exercise name) first, in the AI prompt and the catalogue plan, and capped at 5. |
| 9 | The filming steps didn't warn about the 0.5× ultra-wide lens (it bends the body at the edges and hurts tracking). | Step 1: "Use the normal 1× lens, not the 0.5× wide one." |
| 10 | Grey text was about 4.4:1 on paper, under AA, and worse in bright gym light. | Muted text darkened to about 5.9:1. |
| 11 | Earlier / Later, remove-pause and the back and settings buttons were 40 px. | 44 px minimum (Apple HIG), with full-width 56 px primary buttons in the thumb zone. |
| 12 | The look wasn't polished. | Design system (D54): Swedish minimal on a 4-column grid, Geist and Geist Mono, hairlines, mono section numbers, and micro-animations always on. |

## Recommended next (in order)

1. **Let people look before they sign up (lazy registration).** Trainers arrive from Instagram bio links. Today the first thing they meet is a sign-up wall. Make the Welcome page, the exercise picker, the filming cards and a sample Reel public, and ask for an account at **Upload** (where compute starts). This usually lifts sign-ups.
2. **Resumable uploads.** Save the multipart upload id and finished parts in IndexedDB. If the page reloads or the phone kills it, ask them to pick the same file again (matched on name, size and date) and send only the missing parts. Also resume automatically when the page becomes visible again.
3. **Web Push after "Make my Reel"**, only when installed (iOS 16.4+ Home Screen apps; the permission prompt must come from a tap, and a "no" can't be asked again on iOS). Email stays the fallback. Then the Badging API for a dot on the icon.
4. **Instagram safe zones.** Our cards keep 150 px top and 330 px bottom clear. Published estimates for Reels UI are about 250 px top and 340 px bottom, plus the right-hand button column (65–120 px). Re-check all 8 styles against a 250 / 340 / 120 px mask in the renderer's overlap test.
5. **"Your video passed the check" notice.** The check takes about a minute and we say "you can leave", but nothing tells them it's ready to choose. A push (once 3 exists) or a quiet email.
6. **Pricing clarity.** The monthly plan works out to $2.00 a Reel, the same as a single and dearer than the 90-pack ($1.50). Show the price per Reel on Buy Reels, and consider 12–15 Reels a month or $14.99. This is a business decision, so it's flagged here, not changed.
7. **Express Checkout** (Apple Pay / Google Pay via Stripe's Express Checkout Element) for the $2 single, shown with the trainer's own preview frame at the pay step. Payment happens right after the "that's my clip with muscles lit up" moment, which is the best time to ask.

## Later / small

- A cool-down timer on "Send a new code" (30 s), with the button showing the countdown.
- "Film Squat again": put the last exercise first in the picker for repeat users.
- Cover frame: let the trainer pick which pause becomes the grid cover. Instagram's grid is now 3:4, so keep the title in the centre 1080×1440.
- Re-check each exercise's filming angle against pose confidence. A 2026 study found phone pose tracking of squats best from a diagonal view about 2 m away. Our side-on cards may lose some tracking for squats and lunges, so measure before changing.

## What's already right (keep)

- Pay after the free check and after seeing your own preview. No watermark, ever (Instagram down-ranks other apps' watermarks).
- 6-digit codes, not magic links (links open in the wrong browser from an installed app). One input with `autocomplete="one-time-code"`, so iOS fills it from Mail.
- Uploads only, with the exact-angle card before upload. The walkthrough is offered once, before the first upload, and is always skippable.
- One main action per screen, in a sticky thumb-zone bar. Plain words ("Reels left", "Making your Reel").

## Sources

- iOS photo picker conversion, no progress: developer.apple.com/forums/thread/731042 · bugs.webkit.org/show_bug.cgi?id=136448
- Background tabs: bugs.webkit.org/show_bug.cgi?id=204681 · groups.google.com/a/chromium.org/g/blink-dev/c/NXZ_aTNzR2w
- Wake Lock in iOS PWAs (18.4): firt.dev/notes/pwa-ios · Progress indicators: nngroup.com/articles/progress-indicators · developer.apple.com/design/human-interface-guidelines/progress-indicators
- Resumable uploads: uppy.io/docs/tus
- Web Push on iOS: webkit.org/blog/13878 · Declarative Web Push: webkit.org/blog/16535 · Badging: developer.mozilla.org/docs/Web/Progressive_web_apps/How_to/Display_badge_on_app_icon
- Codes vs links: hanko.io/blog/magic-links-vs-email-passcodes · web.dev/articles/sms-otp-form
- Lazy registration: ui-patterns.com/patterns/LazyRegistration · cxl.com/saas-signup-flows · Permission requests: nngroup.com/articles/permission-requests
- Paywall timing: revenuecat.com/blog/growth/app-value-paywall · Express Checkout: docs.stripe.com/elements/express-checkout-element · Credits pricing: stripe.com/resources/more/credits-pricing-models-for-scaling-businesses-explained
- Install promotion: web.dev/articles/promote-install · iOS 26 Safari: webkit.org/blog/16993 · macrumors.com/guide/ios-26-safari-features · In-app browsers: progressier.com/pwa-capabilities/in-app-browser
- Filming tips (no 0.5× lens): hudl.com/support/v3/resources/volleyball-recording-tips · Pose angle study: mhealth.jmir.org/2026/1/e82412
- Web Share needs a fresh tap: developer.mozilla.org/docs/Web/API/Navigator/share · Sharing to Reels is native-only: developers.facebook.com/docs/ios/sharing-to-reels-instagram · Original content: creators.instagram.com/original-content-guidelines
- Reels sizes and safe zones: hopperhq.com/blog/instagram-reel-size · Grid 3:4: planoly.com/blog/instagram-updates-jan-2025 · Hashtag limit: socialmediatoday.com/news/instagram-implements-new-limits-on-hashtag-use/808309
- Targets and contrast: w3.org/WAI/WCAG22/Understanding/target-size-minimum · w3.org/WAI/WCAG22/Understanding/contrast-enhanced · Motion: w3.org/WAI/WCAG22/Understanding/pause-stop-hide (progress animations count as essential)
