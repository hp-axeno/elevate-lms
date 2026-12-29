# Test notes: course 8 (live quiz)

Tested in headless Chromium against a stand-in SCORM 1.2 API (it records every call), 1280x800 and a 390x844 phone. Console: no errors.

| Check | Result |
|---|---|
| Perfect run | 100, `passed` |
| All wrong | 0, `failed` |
| 8 of 10 right | 80, `passed` |
| Lifelines | 50:50 removes two options, Swap changes the question, each can be used once; all disable after use |
| Timeout | After 21 s the question shows Time is up |
| Resume | Reopens at question 5 with 750 points |
| Exit | `pagehide` sends `session_time` and `LMSFinish` |

Not tested: a real LMS or SCORM Cloud, the Elevate player with a real login, real phones, screen readers, SCORM 2004 behaviour.
