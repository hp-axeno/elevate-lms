// Quick overviews (the animated "Watch first" block) for the JLR courses: one for each JLR document the owner supplied.
// Plain-language rewrites of the courses, which are themselves written from the documents: no rules, amounts or facts beyond them.
// Anything the documents do not say is a visible placeholder, never invented.
import type { ExplainerDef } from '../../src/lib/explainer/types';

const S = (id: string, title: string, source: string, captions: string[], visual: ExplainerDef['scenes'][number]['visual'], extra: { idea?: string; animation?: string; placeholder?: string } = {}) =>
  ({ id, title, source, idea: extra.idea ?? '', animation: extra.animation ?? '', captions, visual, ...(extra.placeholder ? { placeholder: extra.placeholder } : {}) });

// ---------------------------------------------------------------- Code of Conduct (shown on JLR Code of Conduct 1)
export const COC_EXPLAINER: ExplainerDef = { version: 1, language: 'en', title: 'The JLR Code of Conduct in two minutes', scenes: [
  S('why', 'Why we have a Code', 'Code of Conduct, Foreword and section D', [
    'The Code of Conduct sets the ethical standards that JLR colleagues are expected to follow in their working lives.',
    'It cannot answer every question, so if you are unsure, ask your manager or the Group Compliance team.',
    'It applies to employees, and also to agency workers, consultants and others acting on JLR’s behalf.'],
    { kind: 'cards', cards: [{ title: 'Standards', text: 'Ethical standards for how we work.', line: 0 }, { title: 'Ask when unsure', text: 'Your manager or Group Compliance.', line: 1 }, { title: 'Who it covers', text: 'Employees and people acting for JLR.', line: 2 }] }),
  S('values', 'Five shared values', 'Code of Conduct, section A (Tata values)', [
    'JLR shares five core values with Tata: integrity, excellence, responsibility, unity and pioneering.',
    'Integrity means being fair, honest, transparent and ethical, so that everything we do can stand public scrutiny.'],
    { kind: 'checklist', items: [{ text: 'Integrity: fair, honest, transparent', line: 1 }, { text: 'Excellence: quality and meritocracy', line: 0 }, { text: 'Responsibility: communities, environment', line: 0 }, { text: 'Unity: trust and mutual respect', line: 0 }, { text: 'Pioneering: bold, customer insight', line: 0 }] }),
  S('toolkit', 'The five-question toolkit', 'Code of Conduct, section C (toolkit)', [
    'When you are not sure you are doing the right thing, ask yourself five questions in order.',
    'Is it legal, does it fit the Code, does it follow JLR policies, and would you tell your colleagues?',
    'Could you stand by it if it became headline news? A no means do not proceed, and unsure means ask for advice.'],
    { kind: 'flow', steps: [{ title: 'Legal?', text: 'Is it legal?', line: 0 }, { title: 'Our Code?', text: 'Does it align with the Code and the Creators’ Code?', line: 1 }, { title: 'Policy?', text: 'Does it comply with JLR policies and procedures?', line: 1 }, { title: 'Colleagues?', text: 'Would you be comfortable telling your colleagues?', line: 1 }, { title: 'Headline?', text: 'Could you stand by it if it became public news?', line: 2 }] }),
  S('people', 'People and conflicts', 'Code of Conduct, section F; course module 2', [
    'Decisions about people are based on merit, and everyone is treated with dignity and respect.',
    'A conflict of interest is any relationship or activity that could stop you fairly doing your job for JLR.',
    'If you spot a possible conflict, report it immediately so that JLR management can decide what to do.'],
    { kind: 'cards', cards: [{ title: 'Merit', text: 'Based on performance, merit, competence and potential.', line: 0 }, { title: 'Respect', text: 'No harassment, violence or threats.', line: 0 }, { title: 'Conflicts', text: 'Report any actual or possible conflict immediately.', line: 2, warn: true }] }),
  S('information', 'Protecting information', 'Code of Conduct, section F; course module 2', [
    'Company and customer information stays confidential, and only authorised people speak to the media.',
    'Never share customer records with a friend, even if they promise to keep them private.',
    'Never trade on price-sensitive information that is not public, and never help anyone else to.'],
    { kind: 'compare', left: { label: 'Do', items: [{ text: 'Get authorisation before sharing company information', line: 0 }, { text: 'Report lost or stolen confidential information', line: 0 }] }, right: { label: 'Do not', items: [{ text: 'Share customer records with friends', line: 1 }, { text: 'Give figures to a journalist', line: 0 }, { text: 'Use price-sensitive information', line: 2 }] } }),
  S('partners', 'Partners and fair play', 'Code of Conduct, sections G, I and K; module 3', [
    'We compete fairly: no cartels, no collusion and no inappropriate exchange of information with competitors.',
    'We choose suppliers fairly on their merits, and we never offer or accept inducements, including promises of future favours.',
    'During an open tender, do not accept an invitation from a bidder, because it could be seen as an inducement.'],
    { kind: 'cards', cards: [{ title: 'Competitors', text: 'Decline, leave the group and report it.', line: 0, warn: true }, { title: 'Suppliers', text: 'Choose on merit, with no inducements.', line: 1 }, { title: 'Open tender', text: 'Do not accept a bidder’s invitation.', line: 2 }] }),
  S('speakup', 'Speak up, stay protected', 'Code of Conduct, Raising Concerns; module 3', [
    'If you see something wrong, talk to your supervisor first, or go to a higher supervisor or Human Resources.',
    'You can also use the Speak-Up confidential service, which an independent external company runs.',
    'JLR does not tolerate retaliation against anyone who reports a legitimate concern.'],
    { kind: 'flow', steps: [{ title: 'Supervisor', text: 'Discuss it and check the facts together.', line: 0 }, { title: 'Higher up', text: 'A higher supervisor or Human Resources.', line: 0 }, { title: 'Speak-Up', text: 'Confidential reporting run by an outside company.', line: 1 }, { title: 'Protected', text: 'No retaliation for reporting in good faith.', line: 2 }] },
    { placeholder: '[Add the Speak-Up website and numbers from the Code]' }),
] };

// ---------------------------------------------------------------- Gifts and Hospitality (CP1-009)
export const GNH_EXPLAINER: ExplainerDef = { version: 1, language: 'en', title: 'Gifts and hospitality in two minutes', scenes: [
  S('why', 'Why it matters', 'CP1-009, Description', [
    'Gifts and hospitality help build business relationships, but excessive ones raise the risk of bribery and corruption.',
    'JLR has zero tolerance for bribery and corruption, so the policy sets the spirit of what is allowed.',
    'It cannot list every case, so use common sense, and use the Code’s Ethical Decision-Making Toolkit.'],
    { kind: 'cards', cards: [{ title: 'Relationships', text: 'Gifts can help build good business ties.', line: 0 }, { title: 'Risk', text: 'Excessive gifts raise the risk of bribery.', line: 1, warn: true }, { title: 'Common sense', text: 'The policy cannot list every case.', line: 2 }] }),
  S('limit', 'The £100 limit', 'CP1-009, Statement and Appendix 1', [
    'You may offer or accept an occasional gift with a market value of £100 or less.',
    'A gift worth more than £100 must not be accepted. Politely decline it and explain that it is against policy.',
    'If you cannot return it, or returning it would cause offence, donate it to the JLR Foundation.'],
    { kind: 'big', value: '£100', unit: 'market value', label: 'is the most an occasional gift may be worth.', chips: [{ text: 'Gifts must be occasional', line: 0 }, { text: 'Over £100: decline politely', line: 1 }, { text: 'Cannot return it: JLR Foundation', line: 2 }] }),
  S('never', 'Never allowed', 'CP1-009, Statement and Appendix 1', [
    'Occasional business-related hospitality that is modest in value and appropriate in the circumstances is allowed.',
    'Never accept cash or cash equivalents like gift vouchers, tickets where the host will not attend, or anything meant to influence a decision.'],
    { kind: 'compare', left: { label: 'Allowed', items: [{ text: 'An occasional gift up to £100', line: 0 }, { text: 'Occasional, modest hospitality', line: 0 }] }, right: { label: 'Never allowed', items: [{ text: 'Cash or gift vouchers', line: 1 }, { text: 'Tickets if the host will not attend', line: 1 }, { text: 'Anything meant to influence', line: 1 }] } }),
  S('care', 'Extra care', 'CP1-009, Statement and Other considerations', [
    'During a tender, do not give or accept gifts if you or the other person helps decide the outcome.',
    'Get approval from Group Compliance before offering anything to a Public Official.',
    'Having flights or hotels paid by a third party is very rare, and needs Group Compliance and your Executive Committee Member.',
    'Invitations that include a spouse or companion are judged together with the main invitation.'],
    { kind: 'cards', cards: [{ title: 'During a tender', text: 'Do not accept gifts if you help decide.', line: 0, warn: true }, { title: 'Public Officials', text: 'Get Group Compliance approval first.', line: 1 }, { title: 'Travel and hotels', text: 'Needs Group Compliance and your Executive Committee Member.', line: 2 }, { title: 'Extra guests', text: 'Spouses and companions count too.', line: 3 }] }),
  S('record', 'Record it', 'CP1-009, Recording Gifts and Hospitality', [
    'Record every gift and hospitality, given or received, on the Group-wide G&H Register.',
    'The only exception is a normal business meal that is occasional and reasonable.',
    'Meals that are lavish, or more frequent than occasional, must be recorded.'],
    { kind: 'checklist', items: [{ text: 'Record gifts on the G&H Register', line: 0 }, { text: 'Exception: normal business meals', line: 1 }, { text: 'Lavish or frequent meals: record them', line: 2 }] }),
  S('outofpolicy', 'An out-of-policy offer', 'CP1-009, Out of Policy Gifts and Hospitality', [
    'If you are offered something outside the policy, politely reject it and explain why.',
    'If it cannot be returned, donate it. Record the offer, and ask Group Compliance if you are unsure.'],
    { kind: 'flow', steps: [{ title: 'Reject', text: 'Politely say it is against JLR policy.', line: 0 }, { title: 'Donate', text: 'If it cannot be returned, donate to the JLR Foundation.', line: 1 }, { title: 'Record', text: 'Log it on the G&H Register.', line: 1 }, { title: 'Ask', text: 'Unsure? Contact Group Compliance quickly.', line: 1 }] }),
  S('takeaway', 'Your takeaway', 'CP1-009, Statement and Dealing With Policy Breaches', [
    'Before accepting, ask whether it is occasional, modest in value and appropriate in all the circumstances.',
    'A breach is a serious matter and is likely to lead to disciplinary action, including potential dismissal.',
    'If you are unsure, contact Group Compliance for guidance as soon as possible.'],
    { kind: 'cards', cards: [{ title: 'Think first', text: 'Is it occasional, modest and appropriate?', line: 0 }, { title: 'A serious matter', text: 'A breach can lead to disciplinary action.', line: 1, warn: true }, { title: 'Ask', text: 'Contact Group Compliance when unsure.', line: 2 }] }),
] };

// ---------------------------------------------------------------- Anti-Bribery and Corruption (CP1-008)
export const ABC_EXPLAINER: ExplainerDef = { version: 1, language: 'en', title: 'Anti-bribery and corruption in two minutes', scenes: [
  S('bribe', 'What is a bribe?', 'CP1-008, Statement', [
    'A bribe is an inducement offered, promised, provided or received to obtain an improper advantage.',
    'Inducements can be cash, extravagant gifts or lavish treatment, and the advantage can be commercial, contractual or personal.',
    'No bribes of any sort may be paid to or accepted from anyone.'],
    { kind: 'cards', cards: [{ title: 'Cash', text: 'Money offered to get an advantage.', line: 0 }, { title: 'Extravagant gifts', text: 'Gifts that go well beyond the modest.', line: 1 }, { title: 'Lavish treatment', text: 'Hospitality meant to win favour.', line: 1 }] }),
  S('stakes', 'What is at stake', 'CP1-008, Description and Statement', [
    'Under UK law, an individual found guilty of bribery can face imprisonment for up to ten years.',
    'JLR could face an unlimited fine, be excluded from tendering for Government contracts, and suffer extensive damage to its reputation.',
    'JLR has zero tolerance, and any breach is likely to lead to disciplinary action or dismissal.'],
    { kind: 'big', value: '10', unit: 'years in prison', label: 'is the most an individual found guilty of bribery can face under UK law.', chips: [{ text: 'JLR: an unlimited fine', line: 1 }, { text: 'Excluded from Government tenders', line: 1 }, { text: 'Serious reputation damage', line: 1 }] }),
  S('flags', 'Spot the warning signs', 'CP1-008 and CP1-009; course red-flag slide', [
    'Warning signs include a gift offered while a tender is open, or a request for a small fee to speed something up.',
    'Cash, tickets the host will not use, and requests to keep it secret or hide it in an invoice are also red flags.'],
    { kind: 'checklist', items: [{ text: 'A gift while a tender is open', line: 0 }, { text: 'A small “facilitation fee”', line: 0 }, { text: 'Cash in an envelope', line: 1 }, { text: 'Tickets the host will not use', line: 1 }, { text: 'Asked to keep it secret', line: 1 }] }),
  S('facilitation', 'Facilitation payments', 'CP1-008, Statement', [
    'A facilitation payment, sometimes called a back-hand or grease payment, speeds up routine government actions like permits or customs.',
    'These payments are expressly forbidden, even when the amount is small.',
    'The one exception is when your safety is threatened, when JLR permits a nominal payment.',
    'You must then report it to your Line Manager, your HR representative and Group Compliance, and a record must be made.'],
    { kind: 'flow', steps: [{ title: 'Forbidden', text: 'Facilitation payments are expressly banned.', line: 1 }, { title: 'Threatened?', text: 'Only if your safety is at risk may a nominal payment be made.', line: 2 }, { title: 'Report', text: 'Tell your Line Manager, HR and Group Compliance.', line: 3 }, { title: 'Record', text: 'A record of the payment must be made.', line: 3 }] }),
  S('slush', 'No slush funds', 'CP1-008, Statement', [
    'JLR must keep financial records and controls that show the business reason for payments to third parties.',
    'Setting up accounts or budgets to facilitate bribes, known as slush funds, is expressly prohibited.',
    'Appropriate, properly recorded hospitality and gifts up to and not exceeding £100 are not prohibited.'],
    { kind: 'cards', cards: [{ title: 'Slush funds', text: 'Accounts or budgets to hide bribes are banned.', line: 1, warn: true }, { title: 'Records', text: 'We keep records showing why we pay third parties.', line: 0 }, { title: 'Allowed', text: 'Appropriate, recorded hospitality, and gifts up to £100.', line: 2 }] }),
  S('tests', 'Two tests for any gift', 'CP1-008, Statement', [
    'Whatever the country or custom, any gift or hospitality must be reasonable.',
    'And it must never be given with the intention of inappropriately influencing the recipient.',
    'JLR accepts that refusing can cause offence, but these two tests always apply.'],
    { kind: 'compare', left: { label: 'It must', items: [{ text: 'Be reasonable', line: 0 }, { text: 'Be appropriate and properly recorded', line: 0 }] }, right: { label: 'It must not', items: [{ text: 'Be meant to influence the recipient', line: 1 }, { text: 'Be a pay-off or kick-back', line: 1 }] } }),
  S('report', 'Your duty to report', 'CP1-008, Statement; Code of Conduct, Raising Concerns', [
    'If you become aware of activity you suspect is bribery or corruption, you have a duty to report it.',
    'Use the channels in the Code of Conduct, such as your supervisor, Human Resources, or the confidential Speak-Up service.',
    'JLR does not tolerate any form of retaliation against anyone reporting legitimate concerns.'],
    { kind: 'flow', steps: [{ title: 'Notice', text: 'You become aware of suspected bribery.', line: 0 }, { title: 'Report', text: 'Use the Code of Conduct reporting channels.', line: 1 }, { title: 'Protected', text: 'Retaliation for reporting is not tolerated.', line: 2 }] },
    { placeholder: '[Add your Speak-Up contact details]' }),
] };

// ---------------------------------------------------------------- Human Rights (CP2-005)
export const HRT_EXPLAINER: ExplainerDef = { version: 1, language: 'en', title: 'Human rights in two minutes', scenes: [
  S('why', 'Our commitment', 'CP2-005, Description and Statement', [
    'JLR expects human rights to be respected in all its worldwide operations and by its business partners.',
    'The policy applies to officers, Directors and employees, and to suppliers and anyone acting on JLR’s behalf.',
    'Any breach is a serious matter and is likely to lead to disciplinary action, dismissal or deselection.'],
    { kind: 'cards', cards: [{ title: 'Operations', text: 'Respect for human rights in all our work.', line: 0 }, { title: 'Suppliers', text: 'Business partners are expected to do the same.', line: 1 }, { title: 'Everyone', text: 'Applies to employees and people acting for JLR.', line: 1 }] }),
  S('labour', 'No forced labour', 'CP2-005, Statement', [
    'JLR does not knowingly deal with any business involved in slavery, human trafficking or other human rights abuses.',
    'JLR does not tolerate forced or involuntary labour of any kind.',
    'It does not confiscate employees’ personal documents, or make anyone pay to secure a job or to work with JLR.',
    'JLR does not employ anyone under the age of 15.'],
    { kind: 'checklist', items: [{ text: 'No slavery or human trafficking', line: 0 }, { text: 'No forced or involuntary labour', line: 1 }, { text: 'No confiscated documents', line: 2 }, { text: 'No payments to get a job', line: 2 }, { text: 'Nobody under 15 employed', line: 3 }] }),
  S('conditions', 'Fair and inclusive work', 'CP2-005, Statement', [
    'JLR strives for safe, inclusive and respectful working conditions, with wages and benefits that comply with the law.',
    'It does not unfairly discriminate on any ground, including race, caste, religion, gender, pregnancy, age or disability.',
    'JLR recognises each employee’s right to freedom of association, including the right to join trade unions.'],
    { kind: 'cards', cards: [{ title: 'Safe and respectful', text: 'Safe, inclusive and respectful conditions.', line: 0 }, { title: 'Lawful pay', text: 'Wages and benefits follow applicable laws.', line: 0 }, { title: 'No discrimination', text: 'No unfair discrimination on any ground.', line: 1 }, { title: 'Trade unions', text: 'The right to join a trade union is respected.', line: 2 }] }),
  S('supply', 'Supply chain checks', 'CP2-005, JLR’s Supply Chain', [
    'JLR sets its human rights requirements for suppliers in its Global Terms and Conditions and a Supplier Sustainability Web Guide.',
    'It carries out targeted due diligence on partners, and can audit suppliers or ask them for third-party certification.',
    'Supply chain partners found to have human rights abuses within their operations may be deselected.'],
    { kind: 'flow', steps: [{ title: 'Rules', text: 'Set in JLR’s Global Terms and the Supplier Web Guide.', line: 0 }, { title: 'Check', text: 'Targeted due diligence on business partners.', line: 1 }, { title: 'Audit', text: 'JLR may audit or ask for certification.', line: 1 }, { title: 'Act', text: 'Partners with abuses may be deselected.', line: 2 }] }),
  S('spot', 'Spotting a concern', 'CP2-005; course scenes 4 to 8 (illustrative)', [
    'Warning signs include workers being asked to hand over passports or pay a fee to get the job.',
    'Another is rejecting a strong applicant because she is pregnant, which is unfair discrimination.',
    'These are illustrative examples; the policy applies to JLR’s own operations and to its supply chain.'],
    { kind: 'cards', cards: [{ title: 'Documents held', text: 'Passports kept “for safekeeping”.', line: 0, warn: true }, { title: 'Fees to get work', text: 'Workers asked to pay to be hired.', line: 0, warn: true }, { title: 'Unfair treatment', text: 'Rejecting an applicant for being pregnant.', line: 1, warn: true }] }),
  S('report', 'Your duty to report', 'CP2-005, Reporting an Issue', [
    'Everyone working with JLR is responsible for reporting suspected or actual human rights abuses.',
    'This applies to abuses inside JLR’s operations and within its supply chain, and it is a duty.',
    'Use the reporting channels in the Code of Conduct and the Supplier Code of Conduct.'],
    { kind: 'flow', steps: [{ title: 'Notice', text: 'You suspect an abuse in JLR or its supply chain.', line: 1 }, { title: 'Report', text: 'Use the Code of Conduct or Supplier Code channels.', line: 2 }, { title: 'Protected', text: 'No retaliation for reporting a concern.', line: 2 }] },
    { placeholder: '[Add your reporting contact details]' }),
  S('takeaway', 'Your takeaway', 'Code of Conduct, section E; CP2-005', [
    'Respect the human rights and dignity of all our stakeholders, in our operations and our supply chain.',
    'If you suspect an abuse, you do not need all the evidence. A reasonable belief reported in good faith is enough.',
    'You are protected: JLR does not tolerate retaliation against anyone who reports a legitimate concern.'],
    { kind: 'cards', cards: [{ title: 'Dignity', text: 'Respect the rights of every person we work with.', line: 0 }, { title: 'Speak up', text: 'Report anything you suspect, in good faith.', line: 1 }, { title: 'Suppliers too', text: 'The same standard applies to our partners.', line: 0 }] }),
] };

/** Course code (see scripts/seed-jlr.ts) -> its overview. The Code of Conduct overview covers all three modules and is shown on module 1. */
export const JLR_EXPLAINERS: Record<string, ExplainerDef> = { 'J-COC1': COC_EXPLAINER, 'J-GNH': GNH_EXPLAINER, 'J-ABC': ABC_EXPLAINER, 'J-HRT': HRT_EXPLAINER };
