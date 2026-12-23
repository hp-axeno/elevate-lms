# Test notes: course 7 (spot the hazard)

Tested in headless Chromium against a stand-in SCORM 1.2 API (it records every call), 1280x800 and a 390x844 phone. Console: no errors.

| Check | Result |
|---|---|
| All 8 found plus 1 false alarm | 94, `passed` |
| 6 of 8 | 75, `failed` |
| 7 of 8 | 88, `passed` |
| 8 of 8 | 100, `passed` |
| Keyboard | Tab and Enter select a hazard |
| Extra time | Timer starts at 3:00 instead of 1:30 |
| Timeout | The round ends with a result (25, `failed`) |
| Resume | Reopens with 3 of 8 found |
| Exit | `pagehide` sends `session_time` and `LMSFinish` |

Not tested: a real LMS or SCORM Cloud, the Elevate player with a real login, real phones, screen readers, SCORM 2004 behaviour.
