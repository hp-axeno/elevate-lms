# Demo SCORM courses

Twelve short SCORM 1.2 courses, one for each interaction style, using generic automotive retail and service content.
All twelve are built. Scores are sent to the LMS as a percentage (0 to 100); the pass mark is 80 where a course is scored.

| # | Course | Style |
|---|---|---|
| 1 | Branching scenario | Decisions with an upset customer |
| 2 | Gamified quest | Levels, XP and badges |
| 3 | 360 walkaround | Hotspots on four views, then a quiz |
| 4 | Troubleshooting lab | Order the steps, then pick the faulty part |
| 5 | Microlearning bursts | Five short bursts, mobile first |
| 6 | Story compliance | Four characters, then an assessment |
| 7 | Spot the hazard | Find hazards in a workshop picture, against a timer |
| 8 | Live quiz | Timer, streaks, lifelines, a local leaderboard with simulated rivals |
| 9 | Flashcards | Spaced practice, saved between visits |
| 10 | Interactive video | Silent animated video that pauses for questions |
| 11 | Role-play dialogue | Chat-style replies with coaching |
| 12 | Escape room | Solve five rooms to unlock the cabinet |

Each course folder has a `TEST-NOTES.md` listing what was checked and what was not.

## Folders
```
scorm-courses/
  _shared/          scorm-api.js (LMS wrapper), common.js (helpers), ui.css (look), index.template.html
  01-branching-scenario/ ... 12-escape-room/
    content.json    ALL the text. Edit this, then rebuild.
    course.js, course.css   the logic and the look
    (course 10 also has scene.js, media/ and a render script)
scripts/build-scorm.ts   builds dist/<slug>.zip
```

## Build
```bash
npm run scorm:build                      # every course
npm run scorm:build -- 01-branching-scenario
```
Zips are written to `dist/` (ignored by git). Each has `imsmanifest.xml` at the root, relative paths only, and no outside links.

## Use in Elevate LMS
Studio, then Import SCORM, then choose the zip. Publish the course, then play it from Learn.

## Test in SCORM Cloud (any outside LMS)
Create a free SCORM Cloud account, choose Add Content, upload the zip, then Launch. Check that completion, score and time appear in the registration report. I could not do this from the build environment, so please report anything unexpected.

## Editing the text
Change `content.json` only. The build checks the file and rebuilds `content.js` inside the zip. Colours come from the app's brand tokens at build time (`src/lib/branding.ts`), so a package keeps the colours it was built with.

## Course 10 video
`media/handover.mp4` and `handover.webm` are silent and about 0.4 MB together. Regenerate them with `node scripts/render-scorm-video.mjs` (needs Playwright with Chromium and ffmpeg). If a browser cannot play or seek the video, the same scenes run as an animation, so the course always works. Captions come from `content.json`.
