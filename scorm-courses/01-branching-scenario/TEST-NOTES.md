# Test notes: course 1 (branching scenario)

Tested in headless Chromium against a stand-in SCORM 1.2 API (it records every call), 1280x800 and a 390x844 phone.

| Check | Result |
|---|---|
| Launch | Intro shows, LMS status set to `incomplete` on start |
| Perfect run (best choice every time) | score.raw 100, status `passed`, 5 interactions all `correct` |
| Weak run (middle choice every time) | score.raw 50, status `failed`, review shows the strongest response |
| Resume | Left after 2 decisions; reopening with the stored `suspend_data` and `lesson_location` opens Decision 3 of 5 with the same trust and points |
| Exit | `pagehide` sends `session_time` and `LMSFinish` once |
| Preview mode (no LMS) | A banner says results are not saved; nothing throws |
| Keyboard | Tab reaches the choices, Enter selects, focus moves to the feedback heading |
| Reduced motion | Animations off |
| Console | No errors |

Not tested: a real LMS or SCORM Cloud, the Elevate player with a real login, real phones, screen readers, SCORM 2004 behaviour.
