# Test notes: course 4 (troubleshooting lab)

Tested in headless Chromium against a stand-in SCORM 1.2 API (it records every call), 1280x800 and a 390x844 phone. Console: no errors.

| Check | Result |
|---|---|
| Perfect run | 100, `passed` |
| Initial order and wrong part | 10, `failed` |
| One swapped pair and the right part | 80, `passed` |
| Drag | A real mouse drag reorders the steps |
| Keyboard | Move up and Move down buttons work and keep focus |
| Resume | Reopens at part 2 |
| Exit | `pagehide` sends `session_time` and `LMSFinish` |

Not tested: a real LMS or SCORM Cloud, the Elevate player with a real login, real phones, screen readers, SCORM 2004 behaviour.
