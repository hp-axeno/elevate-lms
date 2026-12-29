// The twelve demo SCORM courses shown on /scorm-demos. The files live in scorm-courses/ and are copied to
// public/demo-courses/<slug>/ by `npm run scorm:build -- --public` (runs automatically before `next build`).
// tests/unit/scorm-demos.test.ts keeps this list in step with the course folders.
export type ScormDemo = { slug: string; title: string; style: string; minutes: number };

export const SCORM_DEMOS: ScormDemo[] = [
  { slug: '01-branching-scenario', title: 'The upset customer: a showroom conversation', style: 'Branching scenario', minutes: 8 },
  { slug: '02-gamified-quest', title: 'Product knowledge quest', style: 'Gamified quest', minutes: 8 },
  { slug: '03-walkaround-360', title: 'Walkaround: a generic electric SUV', style: '360 walkaround', minutes: 8 },
  { slug: '04-troubleshooting-lab', title: 'Troubleshooting lab: the car that will not start', style: 'Troubleshooting lab', minutes: 8 },
  { slug: '05-microlearning-bursts', title: 'Showroom skills in five bursts', style: 'Microlearning', minutes: 6 },
  { slug: '06-story-compliance', title: 'Maya’s first quarter: a compliance story', style: 'Story-based compliance', minutes: 9 },
  { slug: '07-spot-the-hazard', title: 'Spot the hazard: the busy workshop', style: 'Spot the hazard', minutes: 6 },
  { slug: '08-live-quiz', title: 'Showroom showdown: the timed quiz', style: 'Live quiz', minutes: 6 },
  { slug: '09-flashcards-spaced', title: 'Showroom and workshop terms: flashcards', style: 'Flashcards with spaced practice', minutes: 8 },
  { slug: '10-interactive-video', title: 'Interactive video: the vehicle handover', style: 'Interactive video', minutes: 7 },
  { slug: '11-role-play-dialogue', title: 'Role-play: the nervous first-time electric buyer', style: 'Role-play dialogue', minutes: 8 },
  { slug: '12-escape-room', title: 'The case of the missing sign-off', style: 'Escape room', minutes: 9 },
];

export const demoBySlug = (slug: string) => SCORM_DEMOS.find((d) => d.slug === slug) ?? null;
export const demoUrl = (slug: string) => `/demo-courses/${slug}/index.html`;
