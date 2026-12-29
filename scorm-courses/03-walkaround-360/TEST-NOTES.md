# Test notes: course 3 (360 walkaround)

Tested in headless Chromium against a stand-in SCORM 1.2 API (it records every call), 1280x800 and a 390x844 phone. Console: no errors.

| Check | Result |
|---|---|
| Quiz lock | Quiz stays locked until all 8 hotspots are visited |
| Perfect run | 100, `passed` |
| 0 of 5 right | 0, `failed` |
| 4 of 5 right | 80, `passed` (the pass mark) |
| Turning | Turn right goes to Side; dragging turns the view |
| Keyboard | Tab and Enter open a hotspot |
| Resume | Reopens on the Side view with 1 of 8 hotspots seen |
| Exit | `pagehide` sends `session_time` and `LMSFinish` |

Not tested: a real LMS or SCORM Cloud, the Elevate player with a real login, real phones, screen readers, SCORM 2004 behaviour.
