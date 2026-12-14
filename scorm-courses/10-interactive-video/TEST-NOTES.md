# Test notes: course 10 (interactive video)

Tested in headless Chromium against a stand-in SCORM 1.2 API (it records every call), 1280x800 and a 390x844 phone. Console: no errors.

| Check | Result |
|---|---|
| Video mode | Plays the MP4 (a server with byte-range support), pauses at each of 5 questions at the right second |
| Perfect run | 100, `passed` |
| Wrong first answer | Replays the review clip, then re-asks; that question scores 0 |
| 4 of 5 first try | 80, `passed` |
| All wrong first | 0, `failed` |
| No byte-range support (the Elevate file route has none today) | The player detects that seeking fails and uses the animated scenes instead; the run completes |
| Fallback | The scene animation runs from `scene.js` and pauses at the questions |
| Captions | On by default; key C toggles; full transcript below the video |
| Resume | Reopens at question 3 |
| Exit | `pagehide` sends `session_time` and `LMSFinish` |

Not tested: a real LMS or SCORM Cloud, the Elevate player with a real login, real phones, screen readers, SCORM 2004 behaviour.
