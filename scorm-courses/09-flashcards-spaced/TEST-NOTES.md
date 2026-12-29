# Test notes: course 9 (flashcards, spaced practice)

Tested in headless Chromium against a stand-in SCORM 1.2 API (it records every call), 1280x800 and a 390x844 phone. Console: no errors.

| Check | Result |
|---|---|
| Perfect run | 36 answers, 100, `passed` |
| About 12% wrong | 89, `passed` |
| About 45% wrong | 168 answers, 48, `failed` |
| Spacing | A missed card comes back 3 cards later |
| Resume | Saved state is about 170 characters and restores the deck |
| Exit | `pagehide` sends `session_time` and `LMSFinish` |

Not tested: a real LMS or SCORM Cloud, the Elevate player with a real login, real phones, screen readers, SCORM 2004 behaviour.
