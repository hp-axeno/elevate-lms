// The JLR courses written from the owner's JLR documents: three Code of Conduct modules and three corporate-policy courses.
// They are added to the seed lists through FLAGSHIP so the seed scripts and the demo kit load them the same way as the other flagship courses.
import type { Flagship } from './seed-flagship';
import { COC_MODULES } from './jlr/coc';
import { POLICY_MODULES } from './jlr/policies';

export const JLR: Flagship[] = [
  { code: 'J-COC1', title: 'JLR Code of Conduct 1: Our values and how we decide', description: 'Why we have a Code, the five shared values, the Creators\' Code and the five-question Ethical Decision-Making Toolkit, with real situations.', topic: 'Compliance', tags: ['compliance', 'mandatory', 'code of conduct', 'jlr'], minutes: 10, bonusXp: 30, catalogue: 'C11', content: COC_MODULES.m1 },
  { code: 'J-COC2', title: 'JLR Code of Conduct 2: Our people and our information', description: 'Respect and fairness at work, conflicts of interest, protecting information and insider trading, using the Code\'s own questions and answers.', topic: 'Compliance', tags: ['compliance', 'mandatory', 'code of conduct', 'jlr'], minutes: 12, bonusXp: 30, catalogue: 'C11', content: COC_MODULES.m2 },
  { code: 'J-COC3', title: 'JLR Code of Conduct 3: Customers, partners and speaking up', description: 'Fair competition, suppliers, group companies and governments, and how to raise a concern and be protected from retaliation.', topic: 'Compliance', tags: ['compliance', 'mandatory', 'code of conduct', 'jlr'], minutes: 12, bonusXp: 40, catalogue: 'C11', content: COC_MODULES.m3 },
  { code: 'J-GNH', title: 'Gifts and Hospitality', description: 'What you may offer or accept, what you must never accept, and what to do with an out-of-policy offer. Based on JLR Corporate Policy CP1-009.', topic: 'Compliance', tags: ['compliance', 'mandatory', 'gifts', 'jlr'], minutes: 12, bonusXp: 40, catalogue: 'C7', content: POLICY_MODULES.gh },
  { code: 'J-ABC', title: 'Anti-Bribery and Corruption at JLR', description: 'What counts as a bribe, how to spot the warning signs, the facilitation-payment rule and your duty to report. Based on JLR Corporate Policy CP1-008.', topic: 'Compliance', tags: ['compliance', 'mandatory', 'anti-bribery', 'jlr'], minutes: 12, bonusXp: 40, catalogue: 'C7', content: POLICY_MODULES.abc },
  { code: 'J-HRT', title: 'Human Rights at JLR', description: 'The principles JLR expects in its operations and supply chain, and your duty to report. Based on JLR Corporate Policy CP2-005.', topic: 'Compliance', tags: ['compliance', 'mandatory', 'human rights', 'jlr'], minutes: 10, bonusXp: 40, catalogue: 'C7', content: POLICY_MODULES.hr },
];
/** The old generic sample courses these replace. They are retired (hidden, history kept) by `npm run db:retire`. */
export const RETIRED_TITLES = ['Code of Conduct', 'Anti-Bribery and Corruption', 'Human Rights'];

/** One completion badge per course group (the same format as the badge lists in the seed scripts). */
export const JLR_BADGES = [
  ['code_ambassador', 'Code of Conduct Ambassador', 'Completed the JLR Code of Conduct module on speaking up', 'shield-check', '#27455C', { type: 'course' }, 30],
  ['gifts_guardian', 'Gifts Guardian', 'Completed Gifts and Hospitality', 'gift', '#B0763C', { type: 'course' }, 30],
  ['clean_hands', 'Clean Hands', 'Completed Anti-Bribery and Corruption at JLR', 'hand', '#2A7F52', { type: 'course' }, 30],
  ['rights_respecter', 'Rights Respecter', 'Completed Human Rights at JLR', 'heart-handshake', '#6B4FA0', { type: 'course' }, 30],
] as const;
export const JLR_BADGE_FOR: Record<string, string> = { 'J-COC3': 'code_ambassador', 'J-GNH': 'gifts_guardian', 'J-ABC': 'clean_hands', 'J-HRT': 'rights_respecter' };
