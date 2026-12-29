# Test notes: course 12 (escape room)

Tested in headless Chromium against a stand-in SCORM 1.2 API (it records every call), 1280x800 and a 390x844 phone. Console: no errors.

| Check | Result |
|---|---|
| Clean run | 100, `passed` |
| Sloppy run (hints and wrong tries) | 40, `failed` |
| Hint | Costs one point (room scores 1 instead of 2) |
| Wrong code | The lock stays shut with a message |
| Lock retry | 90, `passed` |
| Resume | Reopens at room 3 with the evidence board kept |
| Exit | `pagehide` sends `session_time` and `LMSFinish` |

Not tested: a real LMS or SCORM Cloud, the Elevate player with a real login, real phones, screen readers, SCORM 2004 behaviour.
