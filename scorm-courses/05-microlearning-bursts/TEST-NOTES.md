# Test notes: course 5 (microlearning bursts)

Tested in headless Chromium against a stand-in SCORM 1.2 API (it records every call), 1280x800 and a 390x844 phone. Console: no errors.

| Check | Result |
|---|---|
| Perfect run | 100, `passed` |
| 1 of 5 right | 20, `failed` |
| 4 of 5 right | 80, `passed` |
| Resume | Reopens after 2 finished bursts |
| Exit | `pagehide` sends `session_time` and `LMSFinish` |

Not tested: a real LMS or SCORM Cloud, the Elevate player with a real login, real phones, screen readers, SCORM 2004 behaviour.
