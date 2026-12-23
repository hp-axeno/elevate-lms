# Test notes: course 11 (role-play dialogue)

Tested in headless Chromium against a stand-in SCORM 1.2 API (it records every call), 1280x800 and a 390x844 phone. Console: no errors.

| Check | Result |
|---|---|
| Perfect run | 100, `passed` |
| Bad replies | 0, `failed` |
| 11 of 12 points | 92, `passed` |
| Resume | Reopens at turn 4 with 6 points |
| Reduced motion | No typing animation |
| Exit | `pagehide` sends `session_time` and `LMSFinish` |

Not tested: a real LMS or SCORM Cloud, the Elevate player with a real login, real phones, screen readers, SCORM 2004 behaviour.
