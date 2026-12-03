# Animated SCORM quick overview: plan and questions (not built)

Your brief says: show a plan, assumptions and up to three questions, and do not build until approved. Its inputs ([course source with page numbers], [2 to 3] minutes, [target], [SCORM version], [25 XP]) were still placeholders, so nothing has been built.

## Proposed approach
* **One vanilla-JS player** (`overview.js`, `overview.html`, `captions.vtt`) used both inside the SCORM package and on the Lesson page (iframe), so there is one implementation to test.
* **Derived-state timeline**: every element has a start and duration tied to a caption line (`data-l`, `data-o`, `data-d`); progress `p` is computed from scene time and set as `--p`; line duration = max(2.2 s, words/2.7 + 0.5 s); scene = sum of lines + 1 s. Scrubbing, keyboard, 1x/1.25x/1.5x, transcript, watched-seconds strip, optional browser voice-over, reduced-motion slide mode.
* **SCORM**: 1.2 and 2004 wrappers (API discovery, 1-per-second watched flags, complete at 90%, sync every 6 s and on pause/seek/scene change/exit, `scene:N|t:S` location, `{v:1,w:"0101…"}` suspend data, ISO 8601 vs HH:MM:SS.SS session time, no localStorage), `imsmanifest.xml` with the quick overview as its own SCO.
* **In the app**: plays above the written lesson; the lesson and quiz below are unchanged; watching earns XP and a badge once (a small idempotent RPC), and does not complete the course.
* **Content**: 6 to 8 scenes following the source sections in order, 2 to 4 caption lines each (8 to 25 words), plain-language rewrite with no added facts, source page on every scene, placeholders for anything the source does not say.
* **Checks I can run here**: timeline maths, completion at 90% once, suspend-data round trip, manifest structure. **Checks I cannot run here**: headless screenshots, a real LMS or SCORM Cloud, Android WebView.

## Questions
1. Which course (paste the source with page numbers)? The scene text has to be written from it, and an AI provider key (Admin > Connectors) would let the app draft it for you to review.
2. SCORM 1.2, 2004, or both, and web only or web plus the Android WebView?
3. Confirm the reward: 25 XP and which badge, once per learner per course?
