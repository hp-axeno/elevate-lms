// JLR corporate policy courses. Written from the JLR policy documents the owner supplied:
//   CP1-009 Gifts and Hospitality (issue 3.4), CP1-008 Anti-Bribery and Corruption (issue 4.1), CP2-005 Human Rights (issue 1.9).
// Training material for this platform, not official JLR documentation. Situations marked "Illustrative" were written for this course.
import type { ModuleContent, Scene } from '../../src/lib/types';
import { LOGO, cards, check, match, mcq, multi, order, poll, scen, scenario, tf, withTopic } from './kit';

const NOTE = 'Illustrative situation written for this course.';

// ---------------------------------------------------------------- Gifts and Hospitality (CP1-009)
const gh: Scene[] = [
  { id: 's1', type: 'title', title: 'Gifts and Hospitality', image_url: LOGO, animation: 'zoom', layout: 'center',
    body: 'What you may offer or accept, what you must never accept, and exactly what to do when an offer is out of policy. Based on JLR Corporate Policy CP1-009.' },
  poll('s2', 'Where are you starting from?', 'A supplier offers you a gift. How confident are you that you would know whether to accept it?', [
    ['Not confident', 'This module walks through the exact rules.'],
    ['Somewhat confident', 'Good. The situations ahead will test the edges.'],
    ['Very confident', 'Great. See whether the £100 rule is the only thing you would check.']]),
  { id: 's3', type: 'callout', title: 'The spirit of the policy', animation: 'rise', source_ref: 'S1',
    body: 'Providing gifts and hospitality is a way of building good business relationships. But offering or accepting excessive gifts and hospitality may increase the risk of actual or perceived bribery and corruption, and JLR has zero tolerance for bribery and corruption. The policy sets the spirit of what is allowable, cannot list every scenario, and expects a common-sense, practical approach. You can also use the Ethical Decision-Making Toolkit in the Code of Conduct.' },
  { id: 's4', type: 'stat', title: 'The one number to remember', animation: 'zoom', source_ref: 'S1', stat: { value: '£100', label: 'is the most a gift may be worth (market value). Gifts must also be occasional. Gifts above £100 go to the JLR Foundation.' } },
  { id: 's5', type: 'comparison', title: 'May and must not', animation: 'slide', source_ref: 'S1', columns: [
    { heading: 'You may', points: ['Offer or accept an occasional gift with a market value of £100 or less', 'Offer or accept hospitality that is occasional, business-related, modest in value and appropriate in all the circumstances'] },
    { heading: 'You must not', points: ['Offer or accept anything that could be perceived as intended to influence a specific business decision', 'Offer or accept a gift worth more than £100', 'Offer or accept cash or cash equivalents, including loans, gift vouchers, and mementos or souvenirs in the form of currency', 'Offer or accept entry to adult entertainment clubs or other inappropriate events or locations', 'Offer or accept tickets to an event where the inviting party does not attend', 'Accept discounts that are not available to JLR Personnel generally'] }] },
  check('s6', 'Accept, record, donate or decline? 1', 'S2', `${NOTE} An established supplier, with no tender running, gives you an occasional gift with a market value of £60. What is the right approach?`, [
    ['You may accept it, and you must record it on the G&H Register.', 'It is occasional and £100 or less, so it is allowed. All gifts offered or received must be recorded on the G&H Register.', true],
    ['Accept it and tell nobody. It is under £100.', 'Being under £100 does not remove the recording requirement. The only exception to recording is attendance at a normal business meal.'],
    ['Decline it. All gifts are banned.', 'Gifts that are occasional and £100 or less are allowed. This one is within the rule, provided it is recorded.']]),
  check('s7', 'Accept, record, donate or decline? 2', 'S2', `${NOTE} A supplier sends you a gift with a market value of £150. What is the right approach?`, [
    ['Politely reject it, explaining that accepting it would be against JLR\'s Corporate Policy. If you cannot return it, or returning it would cause offence, donate it to the JLR Foundation.', 'Right. Gifts worth more than £100 must not be accepted. If it cannot be returned or doing so would cause offence, it is donated to the JLR Foundation.', true],
    ['Keep it. It is only a little over the limit.', 'The limit is £100. Anything above must not be accepted.'],
    ['Share it among your team.', 'The policy says gifts above £100 are donated to the JLR Foundation, not shared among colleagues.']]),
  check('s8', 'Accept, record, donate or decline? 3', 'S2', `${NOTE} A supplier gives you a £20 gift voucher. What is the right approach?`, [
    ['Politely decline. Gift vouchers are cash equivalents, which are never allowed.', 'Right. The £100 limit does not matter here. Cash and cash equivalents, including gift vouchers, must never be offered or accepted.', true],
    ['Accept it. £20 is well under £100.', 'Cash equivalents are banned whatever their value.'],
    ['Accept it and record it.', 'Recording does not make a prohibited gift acceptable. Gift vouchers must not be accepted.']]),
  check('s9', 'Accept, record, donate or decline? 4', 'S2', `${NOTE} A supplier invites you to a sporting event, but the person inviting you cannot attend. They suggest you take your family. What is the right approach?`, [
    ['Decline. Tickets to an event where the inviting party does not attend must not be accepted.', 'Right. Hospitality needs both JLR and the inviting or invited party present for the duration of the event.', true],
    ['Accept. The tickets are free and the event is good PR.', 'The policy lists tickets where the inviting party does not attend as something you must not accept.'],
    ['Accept if your manager does not mind.', 'A manager cannot approve something the policy prohibits.']]),
  { id: 's10', type: 'flipcards', title: 'Extra care: tenders, officials and travel', animation: 'rise', source_ref: 'S3', cards: cards([
    ['During a tender', 'Extra caution is needed, whether a supplier offers G&H to JLR or JLR offers G&H while competing for business. Gifts should not be given or accepted during a tender if you or the recipient are part of the decision-making process. Consult Group Compliance if you intend to offer or accept hospitality in these circumstances.'],
    ['Public Officials', 'Obtain approval from Group Compliance before offering G&H to Public Officials. A Public Official is anyone elected or appointed to a position of official administrative, judicial or legislative public authority.'],
    ['Travel and accommodation', 'Costs should be incurred and reclaimed under JLR\'s expenses policy. Having air travel or overnight accommodation paid by a third party is very rare and needs approval from Group Compliance and your Executive Committee Member.'],
    ['Additional guests', 'Invitations that extend to spouses or other companions must be considered together with the main invitation. If you are unsure whether it would be appropriate, consult Group Compliance.'],
    ['Prizes and discounts', 'A "prize" at a conference is treated like a gift. Do not accept discounts that are not available to JLR Personnel generally.']]) },
  check('s11', 'Accept, record, donate or decline? 5', 'S3', `${NOTE} You are on the panel evaluating bids, and one bidder offers you a gift. What is the right approach?`, [
    ['Do not accept it. Gifts should not be given or accepted during a tender if you are part of the decision-making process.', 'Right. Extra caution applies during a tender, and Group Compliance can advise on hospitality.', true],
    ['Accept it, as long as it is under £100.', 'The £100 limit is not the only test. During a tender, gifts should not be accepted if you are part of the decision-making.'],
    ['Accept it and give it back after the tender.', 'Accepting it during the tender is the problem, whatever happens afterwards.']]),
  { id: 's12', type: 'steps', title: 'An out-of-policy offer: what to do', animation: 'slide', source_ref: 'S4', cards: cards([
    ['Politely reject it', 'Explain that accepting it would be against JLR\'s Corporate Policy.'],
    ['If you cannot return it', 'If a gift is worth more than £100 and cannot be returned, or returning it would cause offence, donate it to the JLR Foundation (engageforgood@jaguarlandrover.com).'],
    ['Record it', 'All G&H offered or received must be recorded on the G&H Register. The only exception is a normal, occasional and reasonable business meal. Lavish or frequent meals must be recorded.'],
    ['Unsure?', 'Consult Group Compliance as soon as possible (Group.Compliance@jaguarlandrover.com).']]) },
  check('s13', 'Accept, record, donate or decline? 6', 'S4', `${NOTE} You have lunch with a supplier you meet regularly. It is an occasional, reasonable business meal. Do you need to record it?`, [
    ['No. Attendance at an occasional, reasonable business meal is the one exception to recording.', 'Right. A meal that is lavish, or more frequent than occasional, must be recorded.', true],
    ['Yes. Everything must be recorded, with no exceptions.', 'There is one exception: normal business meals that are occasional and reasonable.'],
    ['No. Meals never need recording, even lavish ones.', 'Lavish meals, or meals that are more frequent than occasional, must be recorded.']]),
  poll('s14', 'Where are you now?', 'After working through these situations, how confident are you that you know what to do with an offered gift?', [
    ['Not yet', 'Revisit the May and must-not comparison, then the out-of-policy steps.'],
    ['Mostly', 'Good. When in doubt, ask Group Compliance before you accept.'],
    ['Yes, confident', 'Great. Remember the consequences: a breach is a serious matter and is likely to lead to disciplinary action, including potential dismissal.']]),
  { id: 's15', type: 'bullets', title: 'Recap', animation: 'fade', source_ref: 'S1', bullets: [
    'Occasional gifts worth £100 or less may be offered or accepted. Above £100: decline, or donate to the JLR Foundation.',
    'Never cash or cash equivalents, never tickets where the host does not attend, never anything meant to influence a decision.',
    'Extra caution during a tender; approval from Group Compliance before offering G&H to Public Officials.',
    'Record all G&H on the G&H Register, except normal occasional business meals.',
    'Unsure? Ask Group Compliance: Group.Compliance@jaguarlandrover.com.'] },
];
const ghQ = withTopic([
  mcq('q1', 'What is the maximum market value of an occasional gift that may be offered or accepted?', 'S1', ['It depends on the supplier', '£100', 'Whatever your manager approves', 'There is no limit'], 1, 'A market value of £100 or less, and the gift must also be occasional.'),
  tf('q2', 'A gift voucher worth £20 may be accepted because it is below £100.', 'S1', false, 'Cash and cash equivalents, including gift vouchers, must never be accepted.'),
  scen('q3', 'You receive a gift worth £150 and cannot return it without causing offence. What do you do?', 'S4', ['Keep it quietly', 'Donate it to the JLR Foundation', 'Give it to a colleague', 'Sell it'], 1, 'Gifts over £100 that cannot be returned are donated to the JLR Foundation.'),
  tf('q4', 'You may accept tickets to an event if the person who invited you will not attend.', 'S1', false, 'Tickets where the inviting party does not attend must not be accepted.'),
  mcq('q5', 'Whose approval is needed before offering G&H to a Public Official?', 'S3', ['Your line manager', 'Group Compliance', 'The supplier', 'Nobody'], 1, 'Obtain approval from Group Compliance first.'),
  multi('q6', 'Which of these are never allowed? Select all that apply.', 'S1', ['Gift vouchers', 'Entry to adult entertainment clubs', 'An occasional modest business lunch', 'Tickets where the host does not attend'], [0, 1, 3], 'An occasional, reasonable business meal is allowed.'),
  tf('q7', 'Every gift and hospitality offered or received must be recorded, except attendance at a normal business meal.', 'S4', true, 'Lavish or frequent meals must be recorded.'),
  match('q8', 'Match each situation to the right step', 'S3', [['Offering a gift to a Public Official', 'Get Group Compliance approval first'], ['Hospitality offered during a tender', 'Extra caution; consult Group Compliance'], ['Third party offers to pay for flights', 'Very rare: needs Group Compliance and Executive Committee Member approval'], ['A conference prize', 'Treat it like a gift']], 'These are the policy\'s "extra care" rules.'),
  order('q9', 'Order the steps for an out-of-policy gift', 'S4', ['Politely reject it and explain the policy', 'If you cannot return it, or it would cause offence, donate it to the JLR Foundation', 'Record it on the G&H Register', 'If unsure, consult Group Compliance as soon as possible'], 'Reject, donate if you cannot return it, record, and ask if unsure.'),
], 'Gifts and Hospitality');
const ghContent: ModuleContent = { scenes: gh, quiz: { pass_mark: 75, shuffle: true, time_limit_sec: 420, questions: ghQ }, sources: [
  { ref: 'S1', excerpt: 'Description and Statement; Appendix 1: gifts and hospitality you must not accept or offer', location: 'JLR Corporate Policy CP1-009 Gifts and Hospitality (issue 3.4, last reviewed 20/03/2026)' },
  { ref: 'S2', excerpt: 'Statement: Record all G&H; occasional, £100 or less; no cash equivalents; tickets where the inviting party does not attend', location: 'CP1-009, Statement and Appendix 1' },
  { ref: 'S3', excerpt: 'Tender processes, Public Officials, travel and accommodation, other considerations', location: 'CP1-009, Statement and Other considerations' },
  { ref: 'S4', excerpt: 'Recording Gifts and Hospitality; Out of Policy Gifts and Hospitality; Asking for Guidance', location: 'CP1-009, sections on recording and out-of-policy offers' }] };

// ---------------------------------------------------------------- Anti-Bribery and Corruption (CP1-008)
const abc: Scene[] = [
  { id: 's1', type: 'title', title: 'Anti-Bribery and Corruption at JLR', image_url: LOGO, animation: 'zoom', layout: 'center',
    body: 'What counts as a bribe, how to spot the warning signs, the facilitation-payment rule and your duty to report. Based on JLR Corporate Policy CP1-008.' },
  poll('s2', 'Where are you starting from?', 'How confident are you that you could recognise an attempt to bribe you or JLR?', [
    ['Not confident', 'This module shows you the warning signs on a real-looking message.'],
    ['Somewhat confident', 'Good. Spot all six warning signs to find out.'],
    ['Very confident', 'Great. See if you catch all six.']]),
  { id: 's3', type: 'callout', title: 'What is a bribe?', animation: 'rise', source_ref: 'S1',
    body: 'A bribe is an inducement offered, promised, provided or received in order to obtain an improper advantage. Inducements can take many forms, including cash, extravagant gifts or lavish treatment. The advantage can be commercial, contractual or personal. No bribes of any sort may be paid to or accepted from customers, suppliers, politicians, government advisors or representatives, or private persons or companies.' },
  { id: 's4', type: 'stat', title: 'Why it matters', animation: 'zoom', source_ref: 'S1', stat: { value: '10 years', label: 'is the maximum prison sentence individuals found guilty of bribery can face under UK law' } },
  { id: 's5', type: 'bullets', title: 'What JLR itself risks', animation: 'rise', source_ref: 'S1', bullets: [
    'If JLR is found to have taken part in, or to have lacked adequate procedures to prevent, bribery anywhere in the world, it could face an unlimited fine',
    'JLR could be excluded from tendering for Government contracts',
    'JLR could suffer extensive damage to its reputation',
    'JLR has zero tolerance. Any breach is a serious matter and is likely to result in disciplinary action or dismissal'] },
  { id: 's6', type: 'hotspot', title: 'Spot the red flags', image_url: '/images/courses/jlr-supplier-email.svg', animation: 'rise', source_ref: 'S2', hotspots: [
    { id: 'h1', x: 94, y: 25, label: 'Timing: a tender is open', detail: 'Extra caution applies during a tender. Gifts should not be accepted if you are part of the decision-making process.' },
    { id: 'h2', x: 94, y: 34, label: 'A "facilitation fee"', detail: 'Facilitation payments (back-hand or grease payments) are expressly forbidden.' },
    { id: 'h3', x: 94, y: 44, label: 'Cash in an envelope', detail: 'Gifts of cash or cash equivalents must never be offered or accepted.' },
    { id: 'h4', x: 94, y: 53, label: 'Tickets the host will not use', detail: 'Tickets to an event where the inviting party does not attend must not be accepted.' },
    { id: 'h5', x: 94, y: 63, label: 'Keep it secret', detail: 'Gifts and hospitality must be recorded. Secrecy is a classic sign that something is wrong.' },
    { id: 'h6', x: 94, y: 72, label: 'Hiding it in an invoice', detail: 'JLR must keep financial records that evidence the business reason for payments to third parties. Establishing accounts or budgets to facilitate bribes ("slush funds") is expressly prohibited.' }] },
  check('s7', 'Quick check: slush funds', 'S3', 'What does the policy say about accounts or internal budgets set up to facilitate bribes or influence transactions?', [
    ['They are expressly prohibited. They are called "slush funds".', 'Right. JLR must also keep financial records and internal controls that evidence the business reason for payments to third parties.', true],
    ['They are allowed if the amounts are small.', 'The policy prohibits them expressly, with no size exception.'],
    ['They are allowed if Finance approves.', 'The policy prohibits them expressly. Approval does not change that.']]),
  { id: 's8', type: 'flipcards', title: 'Facilitation payments', animation: 'rise', source_ref: 'S3', cards: cards([
    ['What is it?', 'A "back-hand" or "grease" payment, made to secure or speed up routine legal government actions, such as issuing permits or releasing goods held in customs.'],
    ['The rule', 'Facilitation payments are expressly forbidden.'],
    ['The one exception', 'If your safety is threatened, JLR permits the making of nominal payments.'],
    ['But you must report it', 'Report the payment to your Supervisor or Line Manager, your HR representative and the Group Compliance Team, and a record of the payment must be made.']]) },
  scenario('s9', 'What would you do? A customs delay', 'S3',
    `${NOTE} A customs official hints that a delayed shipment will be released this week if you make a small cash payment. Nobody is threatening you.`, [
      ['Pay a small amount. It is only to speed things up.', 'Facilitation payments are expressly forbidden. No threat to your safety means the exception does not apply.'],
      ['Refuse to pay, and report the approach to your Supervisor or Line Manager and Group Compliance.', 'Right. There is a duty to report any suspected bribery or corruption.', true],
      ['Ask a colleague to pay so it does not count as you.', 'Paying through someone else is still a facilitation payment.']]),
  scenario('s10', 'What would you do? Your safety is threatened', 'S3',
    `${NOTE} While abroad, someone threatens your safety unless you hand over a small payment.`, [
      ['Refuse to pay whatever happens.', 'The policy does not ask you to put your safety at risk.'],
      ['Make the nominal payment to stay safe, then report it to your Supervisor or Line Manager, HR representative and the Group Compliance Team, and make sure a record is made.', 'Right. Safety comes first, but the payment must be reported and recorded.', true],
      ['Make the payment and tell no one. The matter is closed.', 'The payment must be reported to your Supervisor or Line Manager, your HR representative and the Group Compliance Team, and a record made.']]),
  { id: 's11', type: 'comparison', title: 'Two tests for any gift or hospitality', animation: 'slide', source_ref: 'S3', columns: [
    { heading: 'It must', points: ['Be reasonable', 'Be appropriate and properly recorded', 'Be a normal entertainment or hospitality, or a gift up to and not exceeding £100'] },
    { heading: 'It must not', points: ['Be given with the intention of inappropriately influencing the recipient', 'Be a bribe in the form of a pay-off, kick-back or facilitation payment'] }] },
  { id: 's12', type: 'callout', title: 'Your duty to report', animation: 'rise', source_ref: 'S4',
    body: 'If you become aware of an activity or conduct that you suspect is bribery or corruption, you have a duty to report it. Suitable channels are set out in the Code of Conduct and the Supplier Code of Conduct, including the confidential Speak-Up service (jlrspeakup.ethicspoint.com) and internal routes such as Human Resources or the Director of Compliance, Ethics and Risk.' },
  poll('s13', 'Where are you now?', 'How confident are you now that you could recognise and respond to a bribery attempt?', [
    ['Not yet', 'Revisit the red-flag email and the facilitation payment cards.'],
    ['Mostly', 'Good. Remember the duty to report, even if you are unsure.'],
    ['Yes, confident', 'Great. Remember: refuse, record and report.']]),
  { id: 's14', type: 'bullets', title: 'Recap', animation: 'fade', source_ref: 'S1', bullets: [
    'A bribe is an inducement to obtain an improper advantage: cash, extravagant gifts or lavish treatment.',
    'Facilitation payments are forbidden. The only exception is a nominal payment when your safety is threatened, which must be reported and recorded.',
    'Slush funds are prohibited, and payments to third parties must have a recorded business reason.',
    'Gifts and hospitality must be reasonable and never intended to influence.',
    'If you suspect bribery or corruption, you have a duty to report it.'] },
];
const abcQ = withTopic([
  mcq('q1', 'A bribe is…', 'S1', ['Any gift', 'An inducement offered, promised, provided or received to obtain an improper advantage', 'A payment above £100', 'Only a payment to a government official'], 1, 'It can be cash, extravagant gifts or lavish treatment.'),
  tf('q2', 'Facilitation payments are allowed when they are small.', 'S3', false, 'They are expressly forbidden. The only exception is when your safety is threatened.'),
  scen('q3', 'Someone threatens your safety unless you make a nominal payment. What does the policy say?', 'S3', ['Never pay, whatever the risk', 'You may pay a nominal amount, then report it and make sure it is recorded', 'Pay and keep it secret', 'Ask the person to call Compliance'], 1, 'JLR permits nominal payments in this case, with reporting and a record.'),
  mcq('q4', 'Under UK law, how long can individuals found guilty of bribery be imprisoned?', 'S1', ['One year', 'Five years', 'Up to ten years', 'Up to twenty years'], 2, 'Up to ten years.'),
  multi('q5', 'Which could JLR face if found to have taken part in, or lacked adequate procedures to prevent, bribery? Select all that apply.', 'S1', ['An unlimited fine', 'Exclusion from tendering for Government contracts', 'Extensive reputational damage', 'A reduced tax bill'], [0, 1, 2], 'These are the consequences the policy lists.'),
  tf('q6', 'Setting up an internal budget to influence transactions is acceptable if Finance approves it.', 'S3', false, 'Establishing such accounts or budgets ("slush funds") is expressly prohibited.'),
  match('q7', 'Match each warning sign with the rule it breaks', 'S2', [['A "facilitation fee"', 'Facilitation payments are forbidden'], ['An envelope of cash', 'Cash and equivalents must never be accepted'], ['Tickets the host will not use', 'No tickets where the inviting party does not attend'], ['Hiding it in an invoice', 'Slush funds and false records are prohibited']], 'Each flag in the email maps to a rule.'),
  tf('q8', 'If you suspect bribery or corruption, you have a duty to report it.', 'S4', true, 'Use the channels in the Code of Conduct and Supplier Code of Conduct.'),
], 'Anti-Bribery');
const abcContent: ModuleContent = { scenes: abc, quiz: { pass_mark: 75, shuffle: true, time_limit_sec: 360, questions: abcQ }, sources: [
  { ref: 'S1', excerpt: 'Description and Statement: definition of a bribe; UK law penalties; consequences for JLR', location: 'JLR Corporate Policy CP1-008 Anti-Bribery and Corruption (issue 4.1, last reviewed 04/02/2026)' },
  { ref: 'S2', excerpt: 'Statement, together with CP1-009 Gifts and Hospitality, Appendix 1', location: 'CP1-008 and CP1-009' },
  { ref: 'S3', excerpt: 'Statement: facilitation payments, slush funds, permitted gifts and hospitality, tests to apply', location: 'CP1-008, Statement' },
  { ref: 'S4', excerpt: 'Statement: duty to report; channels in the Code of Conduct and Supplier Code of Conduct', location: 'CP1-008, Statement; Code of Conduct, Raising Concerns' }] };

// ---------------------------------------------------------------- Human Rights (CP2-005)
const hr: Scene[] = [
  { id: 's1', type: 'title', title: 'Human Rights at JLR', image_url: LOGO, animation: 'zoom', layout: 'center',
    body: 'The principles JLR expects in its own operations and from its suppliers, and your duty to report. Based on JLR Corporate Policy CP2-005.' },
  poll('s2', 'Where are you starting from?', 'How confident are you that you could recognise a human rights concern in JLR\'s operations or supply chain?', [
    ['Not confident', 'This module sets out the principles and what to do.'],
    ['Somewhat confident', 'Good. You will test it with a real-world style situation.'],
    ['Very confident', 'Great. See whether the details match what you know.']]),
  { id: 's3', type: 'flipcards', title: 'Our key principles', animation: 'rise', source_ref: 'S1', cards: cards([
    ['No slavery or abuses', 'JLR does not knowingly engage with or deal with any business involved in slavery, human trafficking or other human rights abuses.'],
    ['No forced labour', 'JLR does not tolerate forced labour or other involuntary labour. It does not confiscate personal documents of employees or force employees to make any payment to secure employment or to undertake work with JLR.'],
    ['Minimum age', 'JLR does not employ anyone under the age of 15.'],
    ['Safe, inclusive, respectful', 'JLR strives to foster safe, inclusive and respectful working conditions, and its recruitment and employment practices, including payment of wages and benefits, comply with applicable laws and regulations.'],
    ['Diversity and equality', 'JLR does not unfairly discriminate on any ground, including race, caste, religion, colour, ancestry, marital status, gender, gender reassignment, sex, sexual orientation, pregnancy, maternity, age, nationality, ethnic origin, disability, veteran status or any other category protected by applicable law.'],
    ['Freedom of association', 'JLR recognises and respects each employee\'s right to freedom of association, including the right to join trade unions.']]) },
  check('s4', 'Quick check: documents and fees', 'S1', 'A new recruit is told to hand over their passport "for safekeeping" and pay a fee to secure the job. Is this consistent with JLR\'s policy?', [
    ['No. JLR does not confiscate personal documents or force anyone to make a payment to secure employment or to work with JLR.', 'Right. This is a feature of forced or involuntary labour, which JLR does not tolerate.', true],
    ['Yes, as long as the recruit agrees.', 'Agreement does not change the rule: JLR does not confiscate documents or force payments to secure work.'],
    ['Yes, if it is a small fee.', 'The policy has no exception for small fees.']]),
  { id: 's5', type: 'flipcards', title: 'Myth or fact?', animation: 'rise', source_ref: 'S1', cards: cards([
    ['Myth: the policy only covers JLR employees.', 'Fact: it applies to JLR officers, Directors and employees, and to all suppliers of goods and services and any other persons or organisations acting on JLR\'s behalf or engaging in business with JLR.'],
    ['Myth: laws in a country override the policy.', 'Fact: it is JLR\'s policy to comply with all laws, rules and regulations governing human rights in the territories where it operates. The policy sets out JLR\'s expectations alongside that.'],
    ['Myth: a minor breach is not a serious matter.', 'Fact: any breach of the policy is regarded as a serious matter and is likely to result in disciplinary action, dismissal or deselection.'],
    ['Myth: joining a trade union can affect your standing.', 'Fact: JLR recognises and respects each employee\'s right to freedom of association, including the right to join trade unions.']]) },
  scenario('s6', 'What would you do? A supplier\'s workers', 'S2',
    `${NOTE} On a supplier visit, a worker quietly tells you that the supplier is holding workers\' passports and charging them a fee to get the job.`, [
      ['Ignore it. It is the supplier\'s business.', 'The policy applies to suppliers too, and everyone working with JLR must report suspected human rights abuses.'],
      ['Report it through the channels in the Code of Conduct or the Supplier Code of Conduct. You have a duty to report suspected abuse in the supply chain.', 'Right. JLR may then assess the supplier, and supply chain partners found to have human rights abuses within their operations may be deselected.', true],
      ['Confront the supplier\'s manager yourself and demand the passports back.', 'Your duty is to report through the proper channels, not to investigate alone.']]),
  { id: 's7', type: 'steps', title: 'How JLR protects its supply chain', animation: 'slide', source_ref: 'S2', cards: cards([
    ['Requirements are set out', 'JLR\'s human rights requirements for supply chain partners are set out in the JLR Global Terms and Conditions and the JLR Global Supplier Sustainability Web Guide: Supplier Environmental and Social Requirements, which includes a Code of Basic Working Conditions.'],
    ['Targeted due diligence', 'JLR undertakes targeted due diligence on third party business partners to assess the risk of human rights abuses in its supply chain.'],
    ['Audits and certification', 'JLR reserves the contractual right to audit suppliers and to ask suppliers to submit third-party assessment or certification of compliance.'],
    ['Consequences', 'Supply chain partners found to have human rights abuses within their operations may be deselected.']]) },
  check('s8', 'Quick check: fair treatment', 'S1', `${NOTE} A hiring manager wants to reject a strong applicant because she is pregnant. What does the policy say?`, [
    ['JLR does not unfairly discriminate on any ground, including pregnancy and maternity.', 'Right. Decisions should not be influenced by protected characteristics.', true],
    ['It is acceptable if the role is demanding.', 'Pregnancy and maternity are named grounds of protection in the policy.'],
    ['It is acceptable if the manager documents it.', 'Documenting a discriminatory decision does not make it acceptable.']]),
  { id: 's9', type: 'callout', title: 'Your duty to report', animation: 'rise', source_ref: 'S3',
    body: 'Everyone working with JLR is responsible for reporting suspected or actual human rights abuses. If you become aware of an activity or conduct that you suspect is an abuse of human rights, either within JLR operations or within JLR\'s supply chain, you have a duty to report this. Suitable channels are set out in the Code of Conduct and Supplier Code of Conduct, including the confidential Speak-Up service (jlrspeakup.ethicspoint.com). JLR does not tolerate retaliation against anyone reporting legitimate concerns.' },
  poll('s10', 'Where are you now?', 'How confident are you now that you could recognise and report a human rights concern?', [
    ['Not yet', 'Revisit the key principles and the supply chain steps.'],
    ['Mostly', 'Good. Remember that you do not need all the evidence; a reasonable belief reported in good faith is enough.'],
    ['Yes, confident', 'Great. Remember your duty to report applies to operations and the supply chain.']]),
  { id: 's11', type: 'bullets', title: 'Recap', animation: 'fade', source_ref: 'S1', bullets: [
    'No slavery, trafficking or forced labour; no confiscated documents; no payments to secure work.',
    'No one under 15 employed; safe, inclusive and respectful working conditions.',
    'No unfair discrimination; freedom of association, including trade unions.',
    'Suppliers are held to the same standard through requirements, due diligence and audits.',
    'You have a duty to report suspected abuses in JLR operations or the supply chain.'] },
];
const hrQ = withTopic([
  mcq('q1', 'JLR does not employ anyone under the age of…', 'S1', ['14', '15', '16', '18'], 1, 'The policy says under the age of 15.'),
  tf('q2', 'JLR may keep an employee\'s personal documents for safekeeping while they work.', 'S1', false, 'JLR does not confiscate personal documents of employees.'),
  tf('q3', 'An employee can be asked to pay a fee to secure a job at JLR.', 'S1', false, 'JLR does not force employees to make any payment to secure employment or undertake work.'),
  multi('q4', 'Which of these are named grounds on which JLR does not unfairly discriminate? Select all that apply.', 'S1', ['Pregnancy', 'Caste', 'Veteran status', 'Favourite football team'], [0, 1, 2], 'The policy lists many protected grounds, including pregnancy, caste and veteran status.'),
  mcq('q5', 'What may happen to a supplier found to have human rights abuses within its operations?', 'S2', ['Nothing', 'It may be deselected', 'It receives a bonus', 'It is promoted'], 1, 'Supply chain partners found to have abuses may be deselected.'),
  match('q6', 'Match each supply chain step with its purpose', 'S2', [['Global Terms and Conditions and the Supplier Sustainability Web Guide', 'Set out JLR\'s requirements for suppliers'], ['Targeted due diligence', 'Assess the risk of abuses in the supply chain'], ['Audits and certification', 'Check that suppliers comply'], ['Deselection', 'A possible consequence of found abuses']], 'These are the four elements of the supply chain section.'),
  scen('q7', 'You suspect a supplier is using forced labour. What should you do?', 'S3', ['Ignore it', 'Report it through the Code of Conduct or Supplier Code of Conduct channels', 'Wait for proof', 'Tell a journalist'], 1, 'You have a duty to report suspected abuses.'),
  tf('q8', 'The policy applies to suppliers and anyone acting on JLR\'s behalf, not only employees.', 'S1', true, 'It also applies to anyone engaging in business with JLR.'),
], 'Human Rights');
const hrContent: ModuleContent = { scenes: hr, quiz: { pass_mark: 75, shuffle: true, time_limit_sec: 360, questions: hrQ }, sources: [
  { ref: 'S1', excerpt: 'Description and Statement: scope and key principles', location: 'JLR Corporate Policy CP2-005 Human Rights (issue 1.9, last reviewed 04/02/2026)' },
  { ref: 'S2', excerpt: 'JLR\'s Supply Chain: requirements, due diligence, audits, deselection', location: 'CP2-005, JLR\'s Supply Chain' },
  { ref: 'S3', excerpt: 'Reporting an Issue: duty to report; channels in the Code of Conduct and Supplier Code of Conduct', location: 'CP2-005, Reporting an Issue; Code of Conduct, Raising Concerns' }] };

export const POLICY_MODULES = { gh: ghContent, abc: abcContent, hr: hrContent };
