# Test notes: course 6 (story compliance)

Tested in headless Chromium against a stand-in SCORM 1.2 API (it records every call), 1280x800 and a 390x844 phone. Console: no errors.

| Check | Result |
|---|---|
| Perfect run | 100, `passed` |
| All wrong | 0, `failed` |
| Retry | Second attempt scores 100 |
| Resume | Reopens at assessment question 3 |
| Exit | `pagehide` sends `session_time` and `LMSFinish` |

Not tested: a real LMS or SCORM Cloud, the Elevate player with a real login, real phones, screen readers, SCORM 2004 behaviour.
