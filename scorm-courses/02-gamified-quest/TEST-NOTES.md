# Test notes: course 2 (gamified quest)

Tested in headless Chromium against a stand-in SCORM 1.2 API (it records every call), 1280x800 and a 390x844 phone. Console: no errors.

| Check | Result |
|---|---|
| Perfect run | score.raw 100, status `passed` |
| All wrong | score.raw 0, status `failed` |
| Resume | Back on the map with 2 of 4 levels done and level 4 still locked |
| Exit | `pagehide` sends `session_time` and `LMSFinish` |

Not tested: a real LMS or SCORM Cloud, the Elevate player with a real login, real phones, screen readers, SCORM 2004 behaviour.
