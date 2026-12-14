# Demo SCORM courses

Twelve short SCORM 1.2 courses, one for each interaction style, using generic automotive retail and service content.
Course 1 (branching scenario) is built. The others follow one at a time.

## Folders
```
scorm-courses/
  _shared/          scorm-api.js (LMS wrapper), common.js (helpers), ui.css (look), index.template.html
  01-branching-scenario/
    content.json    ALL the text. Edit this, then rebuild.
    index logic     course.js, course.css
scripts/build-scorm.ts   builds dist/<slug>.zip
```

## Build
```bash
npm run scorm:build                      # every course
npm run scorm:build -- 01-branching-scenario
```
Zips are written to `dist/` (ignored by git). Each has `imsmanifest.xml` at the root, relative paths only, and no outside links.

## Use in Elevate LMS
Studio, then Import SCORM, then choose the zip. Publish the course, then play it from Learn.

## Test in SCORM Cloud (any outside LMS)
Create a free SCORM Cloud account, choose Add Content, upload the zip, then Launch. Check that completion, score and time appear in the registration report. I could not do this from the build environment, so please report anything unexpected.

## Editing the text
Change `content.json` only. The build checks the file and rebuilds `content.js` inside the zip. Colours come from the app's brand tokens at build time (`src/lib/branding.ts`), so a package keeps the colours it was built with.
