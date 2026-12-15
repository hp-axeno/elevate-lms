import type { CourseDef } from './types';

/** Sample content only. It teaches widely accepted principles and names no company-specific limits, thresholds or approval routes: those are the client's business rules and must come from their own policy. */
export const ANTI_BRIBERY: CourseDef = {
  id: 'sample-anti-bribery', title: 'Anti-bribery and corruption', language: 'en', passMark: 80, minutes: 15,
  note: 'Sample course. Replace the examples and the "what to do" steps with your own policy before use.',
  lessons: [
    { id: 'welcome', title: 'Welcome', blocks: [
      { t: 'hero', eyebrow: 'Mandatory training', title: 'Anti-bribery and corruption', text: 'A short, practical course on spotting bribery, handling gifts and hospitality, and speaking up. About 15 minutes.', cover: { seed: 'welcome' }, imageSlot: 'media/welcome.jpg' },
      { t: 'list', heading: 'By the end you will be able to', items: ['Explain what counts as a bribe, even when it is not money.', 'Decide whether a gift or invitation is appropriate.', 'Recognise the warning signs when working with third parties.', 'Know how and when to speak up.'] },
      { t: 'callout', label: 'How it works', text: 'Scroll at your own pace. Your place is saved, so you can leave and come back. The final quiz needs 80% to pass.' },
    ] },
    { id: 'what', title: 'What counts as bribery', blocks: [
      { t: 'text', heading: 'The simple definition', body: ['Bribery is offering, giving, asking for or accepting anything of value to influence a decision, or to gain an improper advantage.', 'It does not need to be cash, and it does not need to succeed. Making the offer can already be an offence.'] },
      { t: 'flip', heading: 'Is it value? Tap each card', hint: 'Tap a card to turn it over.', cards: [
        { front: 'A "consulting fee" with no real work behind it', back: 'Yes. Payments for services that are not delivered can hide a bribe.' },
        { front: 'Tickets to a final for a decision maker mid-tender', back: 'Yes. The timing makes it look like an attempt to influence the outcome.' },
        { front: 'A job offer for an official\'s relative', back: 'Yes. Favours and jobs are "anything of value".' },
        { front: 'A branded pen at a conference', back: 'Usually no. Low value, open and given to everyone.' } ] },
      { t: 'callout', label: 'Good to know', text: 'Laws such as the UK Bribery Act 2010 and the US Foreign Corrupt Practices Act can apply to a company and its people anywhere in the world. Your company policy may be stricter than the law, and you must follow the stricter rule.' },
      { t: 'check', heading: 'Quick check', question: 'Which of these is bribery?', options: [
        { text: 'Paying an official so a licence is approved sooner than it should be', correct: true },
        { text: 'Paying the published fee for a standard licence', correct: false },
        { text: 'Sending a thank-you card to a supplier', correct: false } ], explain: 'Paying to get an improper advantage is bribery. Published, official fees are not.' },
    ] },
    { id: 'gifts', title: 'Gifts and hospitality', blocks: [
      { t: 'text', heading: 'Kindness or influence?', body: ['Gifts and hospitality are a normal part of business. They become a problem when they are meant to, or could look as if they are meant to, influence a decision.'] },
      { t: 'accordion', heading: 'Ask yourself four questions', items: [
        { q: 'Is it proportionate?', a: 'Modest in value and in line with what is normal for the occasion and the people involved.' },
        { q: 'Is it transparent?', a: 'Given openly, recorded as your policy requires, and you would be comfortable if your manager or a journalist saw it.' },
        { q: 'Is the timing right?', a: 'Not during a tender, negotiation or decision involving the other party.' },
        { q: 'Is it never cash?', a: 'Cash and cash equivalents, such as vouchers, are not appropriate.' } ] },
      { t: 'scenario', heading: 'What would you do?', story: 'A supplier whose contract you are about to review invites you and your team to an expensive weekend away, all costs paid.', options: [
        { text: 'Accept. It is only networking.', correct: false, feedback: 'The value and the timing make this look like an attempt to influence the review. Do not accept.' },
        { text: 'Politely decline, and tell your manager about the offer.', correct: true, feedback: 'Correct. Decline, and record the offer as your policy requires.' },
        { text: 'Accept, but pay your own flight.', correct: false, feedback: 'Paying part does not remove the problem. The offer and the timing are still the issue.' } ] },
    ] },
    { id: 'third', title: 'Payments and third parties', blocks: [
      { t: 'text', heading: 'Bribes can be paid for you', body: ['A company can be responsible for bribes paid by agents, consultants, distributors and other partners acting on its behalf.'] },
      { t: 'steps', heading: 'Before you work with a third party', items: [
        { title: 'Know who they are', body: 'Check who owns the business and whether they have links to public officials.' },
        { title: 'Check the need', body: 'Is there a real service, and is the fee in line with the market?' },
        { title: 'Put it in writing', body: 'A clear contract, with anti-bribery terms and an invoice for what was delivered.' },
        { title: 'Keep watching', body: 'Look out for changes: new payment accounts, unusual requests, or bills that do not match the work.' } ] },
      { t: 'accordion', heading: 'Warning signs', items: [
        { q: 'Requests for cash or for payment to another country or person', a: 'Always ask why. Do not pay until you have a clear, documented reason.' },
        { q: 'Vague invoices such as "miscellaneous fees"', a: 'Every payment should say what it is for.' },
        { q: 'Small payments to speed up routine paperwork', a: 'These are often called "facilitation payments". Most company policies ban them. Follow yours, and ask if unsure.' } ] },
    ] },
    { id: 'speak', title: 'Speak up', blocks: [
      { t: 'text', heading: 'If something looks wrong', body: ['Raising a concern early protects you, your colleagues and the company. You do not need proof, only a reasonable concern.'] },
      { t: 'steps', heading: 'What to do', items: [
        { title: 'Pause', body: 'Do not agree, pay or accept until you have asked.' },
        { title: 'Write down the facts', body: 'Who, what, when and any messages you received.' },
        { title: 'Raise it', body: 'Tell your manager or the compliance team, or use the reporting channel in your policy.' },
        { title: 'Stay protected', body: 'Good-faith reports must not lead to punishment. If you face pressure, report that too.' } ] },
      { t: 'check', question: 'You are asked for a small cash payment to "speed things up". What should you do?', options: [
        { text: 'Pay it. It is small.', correct: false },
        { text: 'Refuse, write down what happened, and report it.', correct: true },
        { text: 'Pay it, but ask for a receipt.', correct: false } ], explain: 'A receipt does not make an improper payment proper. Refuse and report it.' },
      { t: 'callout', label: 'Remember', text: 'If you are unsure whether something is acceptable, ask before you act. Asking is always the right choice.' },
    ] },
  ],
  quiz: [
    { id: 'q1', kind: 'single', prompt: 'Which best describes bribery?', options: ['Offering or accepting anything of value to influence a decision', 'Paying an official, published fee', 'Sending a thank-you card'], correct: [0], explain: 'Bribery is about influence and improper advantage, and it does not have to involve cash.' },
    { id: 'q2', kind: 'single', prompt: 'A supplier invites you to an expensive event during a tender you are running. What do you do?', options: ['Accept, as long as you pay your travel', 'Decline and report the offer as your policy requires', 'Accept if your manager does not mind'], correct: [1], explain: 'The value and the timing make it inappropriate. Decline and record the offer.' },
    { id: 'q3', kind: 'multi', prompt: 'Select all the warning signs when working with a third party.', options: ['Requests to pay in cash or to a different country', 'A clear contract and detailed invoices', 'A vague invoice for "miscellaneous fees"', 'A fee in line with the market'], correct: [0, 2], explain: 'Unusual payment requests and vague invoices are warning signs. Clear contracts and market fees are good practice.' },
    { id: 'q4', kind: 'single', prompt: 'Who can be held responsible for a bribe paid by an agent working for your company?', options: ['Only the agent', 'The company and potentially you', 'Nobody, because you did not pay it'], correct: [1], explain: 'A company can be responsible for bribes paid on its behalf, and individuals can be too.' },
    { id: 'q5', kind: 'single', prompt: 'You are worried about a payment request. What is the best first step?', options: ['Ignore it', 'Pause, write down the facts, and raise it', 'Handle it yourself quietly'], correct: [1], explain: 'Pause and raise it early. You do not need proof, only a reasonable concern.' },
  ],
};
