// JLR Code of Conduct, split into three short modules. Written from "Jaguar Land Rover Code of Conduct" (July 2025). Training material for this platform, not official JLR documentation.
import type { ModuleContent, Scene } from '../../src/lib/types';
import { LOGO, cards, check, match, mcq, multi, order, poll, scen, scenario, tf, withTopic } from './kit';

const NOTE = 'Illustrative situation written for this course.';

// ---------------------------------------------------------------- Part 1: values and how we decide
const s1: Scene[] = [
  { id: 's1', type: 'title', title: 'JLR Code of Conduct 1: Our values and how we decide', image_url: LOGO, animation: 'zoom', layout: 'center',
    body: 'Why we have a Code, the values behind it and a five-question toolkit for the moments when the right thing is not obvious.' },
  poll('s2', 'Where are you starting from?', 'How confident are you that you would know what to do if you were not sure something was the right thing to do?', [
    ['Not very confident', 'That is a fine place to start. This module gives you a simple five-question toolkit.'],
    ['Fairly confident', 'Good. You will test that with a few real situations.'],
    ['Very confident', 'Great. See whether the toolkit confirms your instincts.']]),
  { id: 's3', type: 'callout', title: 'Why we have a Code', animation: 'rise', source_ref: 'S1',
    body: 'The Code of Conduct lays down the ethical standards JLR colleagues need to observe in their professional lives. It cannot answer every question or dilemma. If you feel uncertain about the right conduct in any situation, seek guidance from your manager or the JLR Group Compliance team.' },
  { id: 's4', type: 'flipcards', title: 'The five core values we share with Tata', animation: 'rise', source_ref: 'S2', cards: cards([
    ['Integrity', 'We will be fair, honest, transparent and ethical in our conduct. Everything we do must stand the test of public scrutiny.'],
    ['Excellence', 'We will be passionate about achieving the highest standards of quality. We will always promote meritocracy.'],
    ['Responsibility', 'We will integrate environmental and social principles in our businesses, being responsible to the communities and environments in which we work.'],
    ['Unity', 'We will invest in our people and partners, enable continuous learning, and build caring and collaborative relationships based on trust and mutual respect.'],
    ['Pioneering', 'We will be bold and agile, courageously taking on challenges, using deep customer insight to develop innovative solutions.']]) },
  check('s5', 'Quick check: which value?', 'S2', 'Which value says that everything we do must stand the test of public scrutiny?', [
    ['Integrity', 'Integrity means being fair, honest, transparent and ethical, so that everything we do can stand public scrutiny.', true],
    ['Pioneering', 'Pioneering is about being bold and agile and developing innovative solutions.'],
    ['Excellence', 'Excellence is about the highest standards of quality and promoting meritocracy.']]),
  { id: 's6', type: 'accordion', title: 'Our Creators\' Code: what I strive never to do', animation: 'slide', source_ref: 'S3', cards: cards([
    ['Customer Love: we love our customers', 'I strive never to make decisions without first considering the customer impact, make decisions that ignore data and customer insight, or deliberately conceal quality issues.'],
    ['Unity: we work as one', 'I strive never to undermine decisions after they are made, exclude those who need to be involved, or put my own agenda above the team agenda.'],
    ['Integrity: we speak the truth', 'I strive never to be dishonest or disrespectful, hide mistakes, or talk about someone behind their back.'],
    ['Growth: we progress together', 'I strive never to hesitate to ask curious questions, de-prioritise my own or others\' learning and development, or disregard feedback.'],
    ['Impact: we are purpose oriented', 'I strive never to let others down by promising what I cannot deliver, blame others instead of taking responsibility for my actions, or stop innovating.']]) },
  { id: 's7', type: 'steps', title: 'The Ethical Decision-Making Toolkit', animation: 'slide', source_ref: 'S4', cards: cards([
    ['1. Is it legal?', 'If the answer is no, do not proceed. If you are unsure, ask for advice.'],
    ['2. Does it align with our Code of Conduct and Creators\' Code?', 'No: do not proceed. Unsure: ask for advice.'],
    ['3. Does it comply with JLR policies and procedures?', 'No: do not proceed. Unsure: ask for advice.'],
    ['4. Would you feel comfortable telling your colleagues?', 'No: do not proceed. Unsure: ask for advice.'],
    ['5. Could you stand by your decision if it became public or headline news?', 'If you can answer yes to every question, you are likely on the right track. If any answer is no or unsure, seek guidance from the Compliance and Ethics team (group.compliance@jaguarlandrover.com) before proceeding.']]) },
  scenario('s8', 'What would you do? Run the toolkit', 'S4',
    `${NOTE} A colleague suggests skipping a required approval to hit a deadline. "No one will notice," they say.`, [
      ['Skip the approval. The deadline matters most.', 'The approval is part of JLR policies and procedures (toolkit question 3), and you could not comfortably tell your colleagues. This fails the toolkit.'],
      ['Run the five questions, stop because it does not comply with policy, and ask Compliance and Ethics for advice on how to meet the deadline properly.', 'Right. A no on a toolkit question means do not proceed, and asking for advice is the route when you are unsure how to move forward.', true],
      ['Skip it, but make sure nobody finds out.', 'Hiding it fails the "comfortable telling your colleagues" and "headline news" questions.']]),
  { id: 's9', type: 'callout', title: 'Stop, think, act responsibly', animation: 'rise', source_ref: 'S5',
    body: 'Ask yourself: Could it endanger someone or cause them injury? Is it illegal or out of line with our policies? Does my conscience reject it? Would I be uncomfortable if the story appeared in the media and my employer or family read about it? Does it feel wrong? If the answer to any of these is yes, stop and consult your reporting manager, Group Compliance, Human Resources, the Legal department or a member of the senior management team.' },
  { id: 's10', type: 'flipcards', title: 'Myth or fact?', animation: 'rise', source_ref: 'S6', cards: cards([
    ['Myth: the Code only applies to employees.', 'Fact: "JLR Personnel" includes officers, Directors and employees, together with other people acting on JLR\'s behalf, such as agency workers, consultants and other representatives. People who deal with JLR are expected to act consistently with the Code too.'],
    ['Myth: if the law allows it, the Code does too.', 'Fact: where the standards under applicable law are lower than the Code, we conduct ourselves as per the Code.'],
    ['Myth: I need proof before I raise a concern.', 'Fact: "good faith" means having a reasonable belief that the information you provide is truthful. It does not mean having all the evidence.'],
    ['Myth: only leaders need to show ethical standards.', 'Fact: leaders are expected to demonstrate commitment through their own behaviour and by setting up appropriate processes, but every person employed by JLR should expect to be held accountable for their conduct.']]) },
  check('s11', 'Quick check: good faith', 'S6', 'A colleague says they cannot report a concern because they do not have all the evidence. What does the Code say?', [
    ['Reporting in good faith only needs a reasonable belief that your information is truthful.', 'Correct. Good faith does not mean having all the evidence about the potential violation.', true],
    ['They must collect complete proof before they speak up.', 'The Code says the opposite: good faith is a reasonable belief, not complete evidence.'],
    ['They should wait until a manager asks them.', 'The Code encourages raising concerns when you become aware of them. Waiting is not required or encouraged.']]),
  { id: 's12', type: 'quote', title: 'From our CEO', animation: 'fade', source_ref: 'S7',
    body: '"What\'s most important is that all of us should strive to do the right thing at all times, in any circumstance." Adrian Mardell, JLR Chief Executive Officer' },
  poll('s13', 'Where are you now?', 'After this module, how confident are you that you could use the five-question toolkit on a real situation?', [
    ['Not yet', 'Revisit the toolkit step path. The questions are the same every time.'],
    ['Mostly', 'Good. Keep the five questions in mind: legal, Code, policy, colleagues, headline.'],
    ['Yes, confident', 'Great. Remember that "unsure" is also a reason to ask for advice.']]),
  { id: 's14', type: 'bullets', title: 'Recap', animation: 'fade', source_ref: 'S1', bullets: [
    'The Code cannot answer every dilemma. Seek guidance when unsure.',
    'Five shared values: Integrity, Excellence, Responsibility, Unity, Pioneering.',
    'Toolkit: legal, Code, policy, colleagues, headline news. No means do not proceed; unsure means ask for advice.',
    'Good faith means a reasonable belief, not complete evidence.',
    'When faced with a dilemma: stop, think, act responsibly.'] },
];
const q1 = withTopic([
  mcq('q1', 'Which value says everything we do must stand the test of public scrutiny?', 'S2', ['Unity', 'Integrity', 'Pioneering', 'Excellence'], 1, 'Integrity: fair, honest, transparent and ethical.'),
  mcq('q2', 'In the Ethical Decision-Making Toolkit, what should you do if you answer "no" to any question?', 'S4', ['Proceed carefully', 'Do not proceed', 'Decide later', 'Ask a friend outside JLR'], 1, 'A no means do not proceed. An unsure answer means ask for advice.'),
  mcq('q3', 'What should you do if you answer "unsure" to a toolkit question?', 'S4', ['Ask for advice before proceeding', 'Assume it is fine', 'Skip that question', 'Wait to see what happens'], 0, 'Seek guidance from the Compliance and Ethics team before proceeding.'),
  order('q4', 'Put the five toolkit questions in order', 'S4', ['Is it legal?', 'Does it align with our Code of Conduct and Creators\' Code?', 'Does it comply with JLR policies and procedures?', 'Would you feel comfortable telling your colleagues?', 'Could you stand by your decision if it became public?'], 'Legal, Code, policy, colleagues, headline news.'),
  tf('q5', 'Good faith means you must have all the evidence before you report a concern.', 'S6', false, 'Good faith means a reasonable belief that your information is truthful.'),
  tf('q6', 'If the law sets a lower standard than the Code, you can follow the lower standard.', 'S6', false, 'Where the law is lower than the Code, we follow the Code.'),
  multi('q7', 'Which of these are part of the "speak up" self-check? Select all that apply.', 'S5', ['Could it endanger someone?', 'Would I be uncomfortable if the media reported it?', 'Does it feel wrong?', 'Is it the cheapest option?'], [0, 1, 2], 'Cost is not part of the check.'),
  match('q8', 'Match each Creators\' Code behaviour with its short name', 'S3', [['We love our customers', 'Customer Love'], ['We work as one', 'Unity'], ['We speak the truth', 'Integrity'], ['We progress together', 'Growth']], 'These are four of the five Creators\' Code behaviours; the fifth is Impact.'),
], 'Code of Conduct');
const m1: ModuleContent = { scenes: s1, quiz: { pass_mark: 75, shuffle: true, time_limit_sec: 360, questions: q1 }, sources: [
  { ref: 'S1', excerpt: 'Foreword and Notes: standards, seeking guidance, the Code does not answer every question', location: 'JLR Code of Conduct (July 2025), Foreword' },
  { ref: 'S2', excerpt: 'A. Tata Values: Integrity, Excellence, Responsibility, Unity, Pioneering', location: 'Code of Conduct, section A' },
  { ref: 'S3', excerpt: 'B. Our Creators\' Code: behaviours and "I strive never to…"', location: 'Code of Conduct, section B' },
  { ref: 'S4', excerpt: 'C. Ethical Decision-Making Toolkit', location: 'Code of Conduct, section C' },
  { ref: 'S5', excerpt: 'Accountability: Speak up… Stop, think, act responsibly', location: 'Code of Conduct, Accountability' },
  { ref: 'S6', excerpt: 'D. Scope (JLR Personnel); E. Core Principles 12 to 14 and the good-faith note', location: 'Code of Conduct, sections D and E' },
  { ref: 'S7', excerpt: 'Message from the Chief Executive Officer', location: 'Code of Conduct, page 2' }] };

// ---------------------------------------------------------------- Part 2: our people and our information
const s2: Scene[] = [
  { id: 's1', type: 'title', title: 'JLR Code of Conduct 2: Our people and our information', image_url: LOGO, animation: 'zoom', layout: 'center',
    body: 'Respect at work, conflicts of interest, and keeping company and customer information safe. Real questions from the Code, with answers.' },
  poll('s2', 'Where are you starting from?', 'How sure are you about when a personal relationship or a second job needs to be declared?', [
    ['Not sure at all', 'This module covers exactly that.'],
    ['I know the basics', 'Good. The examples will test the edges.'],
    ['Very sure', 'Great. Check your answers against the Code\'s examples.']]),
  { id: 's3', type: 'accordion', title: 'Respect and fairness at work', animation: 'rise', source_ref: 'S1', cards: cards([
    ['Equal opportunity', 'We provide equal opportunities to all JLR Personnel and eligible applicants. We do not unfairly discriminate on any ground, including race, caste, religion, colour, ancestry, marital status, gender, gender reassignment, sex, sexual orientation, pregnancy, maternity, age, nationality, ethnic origin, disability, veteran status or any other category protected by applicable law.'],
    ['Decisions based on merit', 'When recruiting, developing and promoting JLR Personnel, decisions are based solely on performance, merit, competence and potential.'],
    ['Dignity and respect', 'Everyone must be treated with dignity and respect. We do not tolerate any form of harassment, violence or threats, whether sexual, physical, verbal or psychological.'],
    ['The right to be heard', 'We have clear and fair disciplinary procedures, which necessarily include an employee\'s right to be heard.']]) },
  scenario('s4', 'From the Code: a recruitment decision', 'S1',
    'JLR has a vacancy for a role that involves extensive travel. One candidate has excellent relevant experience, but is a single parent. You feel the travel would significantly hinder their ability to cope. What should you do?', [
      ['Rule the candidate out. They will not cope with the travel.', 'The Code says we cannot presume the candidate would not meet the travel requirements. Being a single parent must not be a ground for discrimination at any stage.'],
      ['Give all eligible candidates an equal opportunity to show they can cope with the travel, and decide on merit.', 'Right. The Code says the decision should be based upon merit and every eligible candidate must have equal opportunity to demonstrate they can meet the requirements.', true],
      ['Ask the candidate to confirm they have no childcare responsibilities.', 'That treats the candidate differently because of a personal circumstance. The decision must be based on merit.']]),
  { id: 's5', type: 'callout', title: 'What is a conflict of interest?', animation: 'rise', source_ref: 'S2',
    body: 'A conflict of interest is any activity, transaction, relationship or service engaged in by an employee, their immediate family (spouse, partner, parents, siblings and children), relatives or a close personal relationship, which may cause concern, based on an objective determination, that the employee could not or might not be able to fairly perform their duties for JLR.' },
  { id: 's6', type: 'flipcards', title: 'Conflict or fine? Flip to find out', animation: 'rise', source_ref: 'S2', cards: cards([
    ['A relative is a principal officer of the supplier you are choosing for JLR.', 'This is an example of a potential conflict: you are in a position to influence a decision about a supplier where a relative is a principal officer, resulting in a benefit to the relative.'],
    ['You are asked to join the Board of a Tata group company.', 'Directorships on the Boards of group companies, joint ventures or associate companies would typically be permitted, provided the time commitment does not disturb your primary duties and you promptly disclose it to Group Compliance.'],
    ['You want a weekend job with a JLR supplier.', 'Outside work must not be with any JLR Retailer, business customer, supplier, distributor or competitor of JLR. You must notify and seek prior approval for any activity that may create an actual or potential conflict.'],
    ['You join a professional body that promotes JLR\'s interests.', 'Memberships or positions in educational or professional bodies, where the association will promote the interests of JLR, would typically be permitted after disclosure to Group Compliance.']]) },
  check('s7', 'From the Code: a new reporting line', 'S3', 'A colleague you are in a relationship with has been moved into your team and will now report to you. What should you do?', [
    ['Report the potential conflict to your supervisor.', 'Right. A close personal relationship where one person evaluates the other\'s performance is likely to create a conflict of interests, so it must be reported.', true],
    ['Say nothing. It is a private matter.', 'The Code says a reporting relationship where one person evaluates the other is likely to create a conflict, so you need to report it.'],
    ['Quietly ask a friend in HR to handle it later.', 'You must report the potential conflict to your supervisor. Informal workarounds do not meet the requirement.']]),
  scenario('s8', 'From the Code: a second job', 'S3',
    'You are an accountant in the finance department. You are offered payment to draw cartoons for a children\'s publication, which you would do at weekends. What should you do before accepting?', [
      ['Accept. It is your own time and has nothing to do with JLR.', 'Outside activity must be checked first: you need to find out whether the Conflicts of Interests policy requires a disclosure.'],
      ['Check whether the Corporate Policy on Conflicts of Interests requires a disclosure so JLR can decide whether it affects its interests. Tell JLR if the situation changes.', 'Right. Once JLR confirms it does not affect its interests you are free to take it up, and you must tell JLR about any change in what you disclosed.', true],
      ['Ask the publisher to keep it confidential from JLR.', 'Hiding it defeats the purpose. You must notify and seek approval where an activity may create a conflict.']]),
  { id: 's9', type: 'steps', title: 'If you spot a possible conflict', animation: 'slide', source_ref: 'S2', cards: cards([
    ['Report it immediately', 'Report the actual or potential conflict and seek approvals as required by the JLR Corporate Policy on Conflicts of Interests.'],
    ['Group Compliance responds', 'The Group Compliance team responds within a reasonable time so you can take any necessary action as advised.'],
    ['Management decides', 'Whether an interest conflicts with JLR\'s interests is determined by JLR management.'],
    ['Keep it up to date', 'It is your duty to bring any change in the situation you disclosed to JLR\'s attention.'],
    ['Failure to disclose', 'If a conflict that should have been disclosed comes to light, management will take a serious view and consider disciplinary action through a fair procedure that respects your right to be heard.']]) },
  { id: 's10', type: 'accordion', title: 'Protecting information', animation: 'rise', source_ref: 'S4', cards: cards([
    ['Company information', 'Get proper authorisation before disclosing company or business information, including through any forum or media such as social media.'],
    ['Personal data', 'We safeguard the privacy of personal data given to or collected by us, in accordance with applicable Corporate Policies and law.'],
    ['Third-party information', 'We safeguard the confidentiality of third-party intellectual property and data, and do not misuse it or share it except in accordance with Corporate Policies or law.'],
    ['Losses', 'Promptly report the loss, theft or destruction of any confidential information and intellectual property or data of JLR or any third party.']]) },
  scenario('s11', 'From the Code: a journalist friend', 'S5',
    'JLR has announced a new business initiative. A friend who is a journalist asks for information for an article. They promise not to quote you or reveal your identity. Should you give it?', [
      ['Yes. Your identity will be protected.', 'Only authorised personnel are permitted to speak to the media, even when the source would stay anonymous.'],
      ['No. Only authorised personnel may speak to the media or provide information of this nature.', 'Right. An assurance of anonymity does not change this.', true],
      ['Share only the details that are already half public.', 'The Code says you must not share information of this nature with the media. Authorised personnel only.']]),
  scenario('s12', 'From the Code: the customer database', 'S5',
    'You maintain JLR\'s customer database. A friend starting a business asks for a few particulars for marketing. They promise to keep the data and the source confidential. Should you share?', [
      ['Yes, a few records will not matter.', 'Customer information must be kept confidential. Sharing any part of the database needs due authorisation.'],
      ['No. Respect the confidentiality of customer information and do not share any part of the database with anyone without due authorisation.', 'Right.', true],
      ['Share it, but remove the surnames.', 'The Code does not allow sharing any part of the database without due authorisation.']]),
  check('s13', 'From the Code: financial figures over drinks', 'S5', 'Over evening drinks a friend asks how JLR is performing. You do not share detailed information, but you give approximate revenue figures. Is this correct?', [
    ['No. Financial information is shared only on a need-to-know basis after requisite approvals.', 'Right. Sharing price-sensitive information that is not generally available could also lead to a violation of insider trading laws.', true],
    ['Yes, because the figures were only approximate.', 'The Code says financial information should be safeguarded and disclosed only on a need-to-know basis after approvals. Approximate figures are still information.'],
    ['Yes, because it was a private conversation.', 'A private setting does not change the rule, and the insider trading laws can apply.']]),
  { id: 's14', type: 'callout', title: 'Insider trading', animation: 'rise', source_ref: 'S6',
    body: 'JLR Personnel must not indulge in any form of insider trading, nor assist others, including immediate family, friends or business associates, to derive any benefit from access to price-sensitive information that is not in the public domain. This includes information about JLR, Tata Motors Limited, other group companies, our clients and our suppliers.' },
  poll('s15', 'Where are you now?', 'How sure are you now about when a relationship, a second job or information-sharing needs a check first?', [
    ['Still unsure', 'Revisit the conflict flip cards and the three "From the Code" scenarios.'],
    ['Mostly sure', 'Good. When in doubt, ask Group Compliance before acting.'],
    ['Very sure', 'Great. Remember to update JLR if your situation changes.']]),
  { id: 's16', type: 'bullets', title: 'Recap', animation: 'fade', source_ref: 'S1', bullets: [
    'Decisions about people are based on merit, with dignity and respect for everyone.',
    'Report actual or potential conflicts of interest immediately; JLR management decides.',
    'Outside work must not be with a JLR retailer, customer, supplier, distributor or competitor.',
    'Only authorised people speak to the media; customer and company information stays confidential.',
    'Never trade on, or help others trade on, price-sensitive information.'] },
];
const q2 = withTopic([
  mcq('q1', 'When recruiting, developing and promoting JLR Personnel, decisions are based solely on…', 'S1', ['Length of service', 'Performance, merit, competence and potential', 'Personal recommendation', 'Availability'], 1, 'Merit, not presumptions about personal circumstances.'),
  tf('q2', 'A close personal relationship where one person evaluates the other\'s performance is likely to create a conflict of interests.', 'S3', true, 'It should be reported to your supervisor.'),
  scen('q3', 'A relative of yours is a principal officer of a supplier bidding for JLR work and you will help choose the winner. What do you do?', 'S2', ['Choose the supplier, as they are the cheapest', 'Report the potential conflict immediately and seek approvals', 'Say nothing unless asked', 'Ask your relative to withdraw quietly'], 1, 'Report it immediately so JLR can manage it.'),
  tf('q4', 'Outside work for a JLR supplier needs no approval if it is done in your own time.', 'S3', false, 'It must not be with a JLR supplier, customer, retailer, distributor or competitor, and activities that may create a conflict need prior approval.'),
  tf('q5', 'A friend who is a journalist may be given information if they promise not to reveal their source.', 'S5', false, 'Only authorised personnel may speak to the media.'),
  mcq('q6', 'Who decides whether an interest conflicts with the interests of JLR?', 'S2', ['The person with the interest', 'JLR management', 'The supplier', 'A colleague'], 1, 'JLR management determines this.'),
  multi('q7', 'Who counts as "immediate family" in the conflict of interests definition? Select all that apply.', 'S2', ['Spouse or partner', 'Parents and siblings', 'Children', 'Your former classmates'], [0, 1, 2], 'The Code lists spouse, partner, parents, siblings and children.'),
  match('q8', 'Match each situation with the right response', 'S4', [['Friend asks for customer database records', 'Do not share without due authorisation'], ['You lose a laptop with confidential data', 'Report the loss promptly'], ['You hold price-sensitive information not yet public', 'Do not trade or help others trade'], ['A journalist asks for background', 'Only authorised personnel may speak to the media']], 'Each rule comes from the Security and Integrity of Information and Assets section.'),
], 'Code of Conduct');
const m2: ModuleContent = { scenes: s2, quiz: { pass_mark: 75, shuffle: true, time_limit_sec: 360, questions: q2 }, sources: [
  { ref: 'S1', excerpt: 'F. Our Personnel: equal opportunity, dignity and respect, right to be heard, and the recruitment Q&A', location: 'JLR Code of Conduct (July 2025), section F, items 1 to 7' },
  { ref: 'S2', excerpt: 'Conflicts of Interests: definition, examples, reporting, management decision, disclosure, approved activities', location: 'Code of Conduct, section F, items 25 to 29' },
  { ref: 'S3', excerpt: 'Q&A on a reporting relationship and on outside work; Working Outside Employment With Us', location: 'Code of Conduct, section F, item 13 and Q&A boxes' },
  { ref: 'S4', excerpt: 'Security and Integrity of Information and Assets', location: 'Code of Conduct, section F, items 14 to 20' },
  { ref: 'S5', excerpt: 'Q&A on the media, the customer database and financial figures', location: 'Code of Conduct, section F, Q&A boxes' },
  { ref: 'S6', excerpt: 'Insider Trading', location: 'Code of Conduct, section F, item 23' }] };

// ---------------------------------------------------------------- Part 3: customers, partners and speaking up
const s3: Scene[] = [
  { id: 's1', type: 'title', title: 'JLR Code of Conduct 3: Customers, partners and speaking up', image_url: LOGO, animation: 'zoom', layout: 'center',
    body: 'Fair competition, working with suppliers and governments, and exactly how to raise a concern and be protected when you do.' },
  poll('s2', 'Where are you starting from?', 'If you thought a colleague or supplier was doing something wrong, how sure are you that you know who to tell?', [
    ['Not sure', 'This module gives you the exact routes.'],
    ['I know one or two routes', 'Good. You will see all of them.'],
    ['Very sure', 'Great. See whether you know the protections too.']]),
  scenario('s3', 'From the Code: the "informal group"', 'S1',
    'You are a Regional Sales Manager and have joined an instant-messaging "informal group" of competitors\' regional sales heads. Its administrator asks for an in-person meeting to informally brainstorm "pricing strategy". What should you do?', [
      ['Go. It is only an informal chat.', 'Meeting competitors to discuss pricing strategy could be an attempt to promote an anti-competitive practice or manipulate prices.'],
      ['Decline the invitation, leave the group and report the incident to your supervisor and to Legal or Group Compliance.', 'Right. The Code says this is how to respond.', true],
      ['Stay in the group but say nothing about prices.', 'The Code says to decline and exit the group, and to report it.']]),
  { id: 's4', type: 'flipcards', title: 'Myth or fact?', animation: 'rise', source_ref: 'S2', cards: cards([
    ['Myth: it is fine to swap pricing hints with a competitor.', 'Fact: we do not enter into anti-competitive behaviour such as abuse of market dominance, collusion, participation in cartels or inappropriate exchange of information with competitors.'],
    ['Myth: a Tata group company should win by default.', 'Fact: select the vendor that, on its own merits, is most appropriate for JLR. Do not select a group company only because of its affiliation.'],
    ['Myth: JLR can donate to the political party it prefers.', 'Fact: JLR does not support any specific political party or candidate and does not give company funds, property or resources as donations to them. Contributions to support democracy need Board approval.'],
    ['Myth: if a colleague makes an untruthful statement at an external meeting, it is not my business.', 'Fact: help your colleague correct it during the meeting if possible. If not, raise it with them afterwards so the misrepresentation can be corrected.']]) },
  check('s5', 'From the Code: the exceptional discount', 'S3', 'You head a purchasing team on a tight budget. You plan to ask a supplier for an exceptional discount on the understanding that you will "make it up to him" in future orders. Would you be violating the Code?', [
    ['Yes. Inducement in any form, including future benefits to the supplier, could compromise your objectivity.', 'Right. It must be avoided because it could compromise your ability to act objectively in the best interests of JLR.', true],
    ['No. It is just good negotiating.', 'Promising future benefits is an inducement and could compromise your objectivity.'],
    ['No, as long as nothing is written down.', 'Whether it is written down does not matter. The inducement itself is the problem.']]),
  check('s6', 'From the Code: the sporting event', 'S3', 'You are a purchasing manager. A supplier with a proposal in an open JLR tender invites you to a premier sporting event as their guest. Should you accept?', [
    ['No. In a key decision-making role in the tender, any unusual benefit could be perceived as an inducement.', 'Right. It could compromise your objectivity.', true],
    ['Yes, if you pay for your own food.', 'The Code says no in this instance: the benefit could be perceived as an inducement while the tender is open.'],
    ['Yes, but tell your team afterwards.', 'Telling people afterwards does not remove the perceived inducement. You should not accept.']]),
  check('s7', 'From the Code: choosing between vendors', 'S2', 'Three finalists include a Tata group company. You rank the group company second on pricing and total cost and select the first-ranked vendor. Is this right?', [
    ['Yes. Select the vendor that, on its own merits, best fits JLR\'s requirements, not because of affiliation.', 'Right.', true],
    ['No. Group companies should always come first.', 'The Code says not to select a group company only because of its affiliation.'],
    ['No. You should always pick the cheapest.', 'Price matters, but the Code also says to consider good references, track record and shared values when relevant. The test is overall merit.']]),
  { id: 's8', type: 'steps', title: 'Who do I tell? Your routes for raising a concern', animation: 'slide', source_ref: 'S4', cards: cards([
    ['Start with a conversation', 'Discuss the situation with your supervisor so you are both clear on the facts.'],
    ['Not comfortable, or not resolved?', 'Contact a higher level supervisor or the Human Resources department.'],
    ['Other internal contacts', 'Human Resources, the Director of Compliance, Ethics and Risk, Corporate Security or the Global Legal Director.'],
    ['Speak-Up confidential reporting', 'Operated by an independent external service to protect confidentiality. Website: jlrspeakup.ethicspoint.com. UK freephone: 0800 048 5871. Lines are available in multiple languages; see the Confidential Reporting Corporate Policy for telephone numbers. (Check these details against the current Code.)']]) },
  scenario('s9', 'From the Code: an instruction that may be illegal', 'S4',
    'Your supervisor asks you to do something you believe may be illegal. You are afraid that if you refuse, you could lose your job. Should you do it?', [
      ['Yes. Keeping your job comes first.', 'Breaking the law is never an option.'],
      ['No. Discuss it with your supervisor to be sure you both understand the facts. If you are not comfortable, go to a higher supervisor, HR, the Director of Compliance, Ethics and Risk or the confidential reporting system.', 'Right.', true],
      ['Do it, but keep a private note in case it comes up later.', 'Breaking the law is never an option. A private note does not make it acceptable.']]),
  scenario('s10', 'From the Code: treated unfairly for speaking up', 'S4',
    'You feel your supervisor is treating you unfairly because you reported a concern. What should you do?', [
      ['Accept it. That is what happens when you speak up.', 'JLR does not tolerate retaliation against anyone reporting legitimate concerns.'],
      ['Promptly report it to a higher level supervisor, HR, the Director of Compliance, Ethics and Risk, or the confidential reporting system.', 'Right. Retaliation against anyone who raises a concern is a violation of the Code.', true],
      ['Stop reporting concerns to avoid trouble.', 'The Code encourages reporting, and says anyone involved in retaliation is subject to disciplinary action.']]),
  { id: 's11', type: 'callout', title: 'You are protected', animation: 'rise', source_ref: 'S4',
    body: 'We do not tolerate any form of retaliation against anyone reporting legitimate concerns. Anyone involved in targeting such a person will be subject to disciplinary action. No one shall suffer a detriment for raising concerns or making disclosures in good faith or in the public interest.' },
  poll('s12', 'Where are you now?', 'Now, how sure are you that you know who to tell if something looks wrong?', [
    ['Still unsure', 'Review the "Who do I tell?" step path. You have four routes.'],
    ['Mostly sure', 'Good. Remember the confidential Speak-Up option if you do not want to talk to someone internally.'],
    ['Very sure', 'Great. Remember you are protected from retaliation.']]),
  { id: 's13', type: 'bullets', title: 'Recap', animation: 'fade', source_ref: 'S2', bullets: [
    'Never exchange information or agree pricing with competitors; report any approach.',
    'No inducements: not even promises of future benefits to a supplier.',
    'Choose suppliers on their own merits, including group companies.',
    'Raise concerns through your supervisor, a higher supervisor, HR, Compliance, Security, Legal or the confidential Speak-Up service.',
    'Retaliation against anyone who raises a concern is not tolerated.'] },
];
const q3 = withTopic([
  scen('q1', 'You discover you are in a messaging group where competitors want to discuss pricing strategy. What should you do?', 'S1', ['Join the discussion quietly', 'Decline, leave the group, and report it to your supervisor and Legal or Group Compliance', 'Stay silent and remain in the group', 'Share the chat with a friend'], 1, 'Decline, exit the group and report it.'),
  tf('q2', 'Promising a supplier "I will make it up to you in future orders" in return for a discount is acceptable negotiation.', 'S3', false, 'Inducement in any form, including future benefits, is not acceptable.'),
  tf('q3', 'You should accept a supplier\'s invitation to a premier sporting event while their proposal is in an open tender you help decide.', 'S3', false, 'It could be perceived as an inducement.'),
  tf('q4', 'A Tata group company should be chosen as a vendor only because it belongs to the group.', 'S2', false, 'Select the vendor that is best on its own merits.'),
  mcq('q5', 'What does JLR say about retaliation against someone who reports a legitimate concern?', 'S4', ['It is sometimes understandable', 'It is not tolerated and leads to disciplinary action', 'It is a private matter', 'It is allowed after six months'], 1, 'No retaliation is tolerated.'),
  multi('q6', 'Which of these are internal contacts for raising a concern? Select all that apply.', 'S4', ['Human Resources', 'Director of Compliance, Ethics and Risk', 'Corporate Security', 'A journalist'], [0, 1, 2], 'The Global Legal Director is also listed. A journalist is never a route.'),
  mcq('q7', 'The Speak-Up confidential reporting service is operated by…', 'S4', ['Your line manager', 'An independent external service', 'The HR department', 'A supplier'], 1, 'It is operated by an independent external service to protect confidentiality.'),
  order('q8', 'Order a sensible response to a supervisor asking you to do something possibly illegal', 'S4', ['Do not do it: breaking the law is never an option', 'Discuss it with your supervisor to be sure you both understand the facts', 'If not comfortable, contact a higher supervisor, HR or Compliance', 'Use the confidential reporting system if needed'], 'Never break the law, check the facts, then escalate.'),
], 'Code of Conduct');
const m3: ModuleContent = { scenes: s3, quiz: { pass_mark: 75, shuffle: true, time_limit_sec: 360, questions: q3 }, sources: [
  { ref: 'S1', excerpt: 'G. Our Customers: Fair Competition and the Regional Sales Manager Q&A', location: 'JLR Code of Conduct (July 2025), section G, items 5 to 7' },
  { ref: 'S2', excerpt: 'Q&A on vendor selection and group companies; K. Governments (political non-alignment); G. Q&A on truthful statements', location: 'Code of Conduct, sections G, K and L' },
  { ref: 'S3', excerpt: 'I. Our Value-Chain Partners and Conflicts of Interests Q&A: inducements and invitations during a tender', location: 'Code of Conduct, sections F and I' },
  { ref: 'S4', excerpt: 'Raising Concerns: Speak-Up, internal reporting, no retaliation, and Q&A', location: 'Code of Conduct, Raising Concerns; section E item 12' }] };

export const COC_MODULES = { m1, m2, m3 };
