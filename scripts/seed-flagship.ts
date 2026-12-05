// Three long, fully interactive sample courses that show every scene type and every quiz format.
// Sample training content written for this platform; not official manufacturer material.
import type { ModuleContent, Question, Scene } from '../src/lib/types';
import { JLR } from './seed-jlr';

export type Flagship = { code: string; title: string; description: string; topic: string; tags: string[]; brand?: string[]; roles?: string[]; minutes: number; bonusXp: number; badgeKey?: string; catalogue: string; content: ModuleContent };

const mcq = (id: string, prompt: string, opts: string[], correct: number, explanation: string, extra: Partial<Question> = {}): Question =>
  ({ id, type: 'mcq', prompt, options: opts.map((text, i) => ({ id: `o${i}`, text })), correct: [`o${correct}`], explanation, points: 10, time_sec: 30, ...extra });
const multi = (id: string, prompt: string, opts: string[], correct: number[], explanation: string): Question =>
  ({ id, type: 'multi', prompt, options: opts.map((text, i) => ({ id: `o${i}`, text })), correct: correct.map((c) => `o${c}`), explanation, points: 15, time_sec: 45 });
const tf = (id: string, prompt: string, isTrue: boolean, explanation: string): Question =>
  ({ id, type: 'true_false', prompt, options: [{ id: 'o0', text: 'True' }, { id: 'o1', text: 'False' }], correct: [isTrue ? 'o0' : 'o1'], explanation, points: 10, time_sec: 20 });
const scen = (id: string, prompt: string, opts: string[], correct: number, explanation: string): Question => ({ ...mcq(id, prompt, opts, correct, explanation), type: 'scenario', points: 15, time_sec: 45 });
const match = (id: string, prompt: string, pairs: [string, string][], explanation: string): Question =>
  ({ id, type: 'match', prompt, left_options: pairs.map(([l], i) => ({ id: `l${i + 1}`, text: l })), right_options: pairs.map(([, r], i) => ({ id: `r${i + 1}`, text: r })),
    correct: Object.fromEntries(pairs.map((_, i) => [`l${i + 1}`, `r${i + 1}`])), explanation, points: 20, time_sec: 60 });
const order = (id: string, prompt: string, steps: string[], explanation: string): Question =>
  ({ id, type: 'ordering', prompt, options: steps.map((text, i) => ({ id: `o${i + 1}`, text })), correct: steps.map((_, i) => `o${i + 1}`), explanation, points: 20, time_sec: 60 });
const cards = (list: [string, string][]) => list.map(([front, back], i) => ({ id: `k${i + 1}`, front, back }));
const topic = (qs: Question[], t: string) => qs.map((q) => ({ ...q, topic: q.topic ?? t, source_ref: q.source_ref ?? 'S1' }));

// ---------------------------------------------------------------- 1. Luxury handover
const handoverScenes: Scene[] = [
  { id: 's1', type: 'title', title: 'The Art of the Luxury Handover', body: 'The handover is the moment a client remembers for years. In 25 minutes you will learn how to prepare, deliver and follow up a handover that feels personal, unhurried and expert.', animation: 'zoom' },
  { id: 's2', type: 'callout', title: 'Why it matters', body: 'Clients judge the whole buying experience by its last chapter. A confident, personal handover turns a purchase into loyalty and referrals.', animation: 'rise' },
  { id: 's3', type: 'accordion', title: 'What this course covers', animation: 'rise', cards: cards([
    ['1. Preparation', 'The 48 hours before the client arrives: vehicle, space, paperwork and personalisation.'],
    ['2. Welcome and walkaround', 'Greeting, the six-point walkaround and tailoring the demonstration to the client.'],
    ['3. Technology set-up', 'Pairing the phone, the connected app and the driver profile, without overwhelming the client.'],
    ['4. The send-off and follow-up', 'Paperwork, the photo moment, the first call and the first 90 days.']]) },
  { id: 's4', type: 'steps', title: 'Preparing in the 48 hours before', animation: 'slide', cards: cards([
    ['Confirm the appointment', 'Call the client, confirm time, who is coming (partner, children) and how long they can stay.'],
    ['Pre-delivery inspection signed off', 'Check the inspection sheet is complete and any accessories are fitted and working.'],
    ['Prepare the space', 'Reserve the handover bay, check lighting, remove clutter and prepare refreshments.'],
    ['Personalise', 'Seat and mirror positions roughly set, a named welcome card, and the client’s preferred drink ready.'],
    ['Paperwork ready', 'Invoice, insurance, registration and warranty documents checked and in a presentation folder.']]) },
  { id: 's5', type: 'flipcards', title: 'The language of a premium welcome', animation: 'rise', cards: cards([
    ['Use their name', 'Greet the client by name within the first minutes and introduce everyone present by name.'],
    ['Slow the pace', 'A handover is not a transaction. Tell the client how long it will take and that there is no rush.'],
    ['Ask before you show', 'Ask how they will use the vehicle (school runs, long drives, towing) before demonstrating anything.'],
    ['Celebrate the moment', 'Acknowledge the occasion. Many clients have waited months for this day.']]) },
  { id: 's6', type: 'hotspot', title: 'The six-point walkaround', image_url: '/images/courses/suv-walkaround.svg', animation: 'rise', hotspots: [
    { id: 'h1', x: 22, y: 56, label: 'Front and lighting', detail: 'Show the lighting signature and explain automatic high beam in one sentence.' },
    { id: 'h2', x: 28, y: 76, label: 'Front wheel and tyres', detail: 'Point out tyre pressure monitoring and where to find the recommended pressures.' },
    { id: 'h3', x: 50, y: 38, label: 'Driver’s door and seat', detail: 'Invite the client in. Set seat, mirrors and steering together and save the driver profile.' },
    { id: 'h4', x: 66, y: 50, label: 'Rear doors and child seats', detail: 'If they have children, show the child-seat anchor points and child locks.' },
    { id: 'h5', x: 86, y: 56, label: 'Boot and load space', detail: 'Demonstrate the powered tailgate and how the rear seats fold.' },
    { id: 'h6', x: 75, y: 76, label: 'Rear wheel and towing', detail: 'For clients who tow, explain the towing features and where the towing guidance is in the handbook.' }] },
  { id: 's7', type: 'knowledge_check', title: 'Quick check', check: { prompt: 'A client tells you they mainly drive in the city with two young children. What should you demonstrate first?', options: [
    { id: 'a', text: 'Child-seat anchor points, child locks and parking aids', correct: true, feedback: 'Yes. Start with what matters most to this client’s daily life.' },
    { id: 'b', text: 'Every off-road driving mode', feedback: 'Useful later, but not the priority for this client.' },
    { id: 'c', text: 'The full infotainment menu, screen by screen', feedback: 'Too much detail too soon overwhelms the client.' }] } },
  { id: 's8', type: 'comparison', title: 'Show versus overwhelm', animation: 'slide', columns: [
    { heading: 'Do', points: ['Demonstrate the five features they will use daily', 'Let the client press the buttons', 'Offer a follow-up session for advanced features'] },
    { heading: 'Avoid', points: ['Reading the handbook aloud', 'Showing every menu on the screen', 'Talking while the client is trying something'] }] },
  { id: 's9', type: 'steps', title: 'Technology set-up in five steps', animation: 'rise', cards: cards([
    ['Pair the phone', 'Pair the client’s phone and check calls and audio work.'],
    ['Connected app', 'Help the client download the app, sign in and link the vehicle.'],
    ['Driver profile', 'Save seat, mirror and climate preferences to their profile.'],
    ['Navigation home', 'Set “Home” and one favourite destination together.'],
    ['Check understanding', 'Ask the client to repeat one task on their own, for example starting navigation home.']]) },
  { id: 's10', type: 'stat', title: 'By the numbers', stat: { value: '45–60 min', label: 'is the typical length of a relaxed, complete handover' }, animation: 'zoom' },
  { id: 's11', type: 'scenario', title: 'Handling a problem on the day', body: 'During the walkaround the client notices a small mark on the rear bumper. They look disappointed.', animation: 'rise', choices: [
    { id: 'c1', text: 'Acknowledge it, apologise, and agree a fix with a clear date before they leave, with the option to delay the handover.', feedback: 'Exactly. Ownership, honesty and choice protect trust.', best: true },
    { id: 'c2', text: 'Reassure them it is barely visible and continue the walkaround.', feedback: 'Minimising the client’s concern damages trust at the worst moment.' },
    { id: 'c3', text: 'Promise it will be fixed “soon” and move on.', feedback: 'A vague promise without a date leaves the client worried.' }] },
  { id: 's12', type: 'timeline', title: 'The first 90 days', animation: 'slide', cards: cards([
    ['Day 1', 'Thank-you message with your direct contact details and a photo from the handover.'],
    ['Within 7 days', 'Courtesy call: check the app connection, answer questions and offer a technology follow-up session.'],
    ['Day 30', 'Invite the client to an owner event or a drive experience.'],
    ['Day 90', 'Review call: any issues, first service reminder and a request for feedback.']]) },
  { id: 's13', type: 'quote', title: 'Client feedback', body: 'They made us feel like the car had been built just for our family, and they called a week later to check we were happy.', animation: 'fade' },
  { id: 's14', type: 'callout', title: 'Escalation rule', body: 'If a client reports a fault in the first 90 days, never promise a fix date before the service team has assessed the vehicle. Escalate to the Service Manager within 24 hours and update the client every two days.', animation: 'rise' },
  { id: 's15', type: 'knowledge_check', title: 'Quick check', check: { prompt: 'When should the first courtesy call happen?', options: [
    { id: 'a', text: 'Within 7 days of delivery', correct: true, feedback: 'Right. Early enough to catch questions while they are fresh.' },
    { id: 'b', text: 'After the first service', feedback: 'That is far too late for questions about the set-up.' },
    { id: 'c', text: 'Only if the client calls first', feedback: 'Proactive contact is part of the standard.' }] } },
  { id: 's16', type: 'bullets', title: 'Recap', animation: 'fade', bullets: ['Prepare 48 hours ahead: vehicle, space, paperwork, personal touches', 'Ask before you show and tailor the walkaround', 'Set up the five essential technology tasks and check understanding', 'Handle problems with honesty, a clear date and a choice', 'Follow up on day 1, within 7 days, at day 30 and day 90'] },
];
const handoverQuiz = topic([
  mcq('q1', 'How long does a relaxed, complete handover typically take?', ['10–15 minutes', '45–60 minutes', '2–3 hours', 'As long as the paperwork takes'], 1, 'A complete handover typically takes 45–60 minutes. Tell the client up front.'),
  order('q2', 'Put the preparation steps in the right order', ['Confirm the appointment with the client', 'Check the pre-delivery inspection is signed off', 'Prepare and personalise the handover space', 'Put the paperwork in the presentation folder'], 'Confirm first, then the vehicle, the space and finally the paperwork.'),
  tf('q3', 'You should demonstrate every feature of the vehicle during the handover so nothing is missed.', false, 'Show the features the client will use daily and offer a follow-up for the rest.'),
  scen('q4', 'A client mentions they tow a horsebox every weekend. Which part of the walkaround deserves extra time?', ['The boot and rear seats', 'Towing features and where towing guidance is found', 'Ambient lighting colours', 'The sound system equaliser'], 1, 'Tailor the walkaround to how the client will use the vehicle.'),
  multi('q5', 'Which of these are part of the five-step technology set-up? Select all that apply.', ['Pair the phone', 'Link the connected app', 'Update the vehicle software', 'Save a driver profile', 'Reset the service interval'], [0, 1, 3], 'Phone, app, driver profile, navigation home and a check of understanding.'),
  match('q6', 'Match each follow-up moment with what happens', [['Day 1', 'Thank-you message and handover photo'], ['Within 7 days', 'Courtesy call about the set-up'], ['Day 30', 'Invitation to an owner event'], ['Day 90', 'Review call and first service reminder']], 'This is the first-90-days follow-up timeline.'),
  scen('q7', 'The client spots a mark on the bumper during the handover. What is the best response?', ['Say it is barely visible', 'Promise it will be fixed soon', 'Apologise, agree a fix with a clear date and offer to delay the handover', 'Offer a discount on accessories instead'], 2, 'Honesty, a clear date and a choice protect the relationship.'),
  tf('q8', 'If a client reports a fault in the first 90 days, you should promise a fix date immediately to reassure them.', false, 'Never promise a date before the service team has assessed the vehicle.'),
  mcq('q9', 'Within how many hours should a fault in the first 90 days be escalated to the Service Manager?', ['2 hours', '24 hours', '72 hours', '7 days'], 1, 'Escalate within 24 hours and update the client every two days.'),
  mcq('q10', 'What is the best way to check the client understood the technology set-up?', ['Ask “Is that all clear?”', 'Give them the handbook', 'Ask them to do one task on their own', 'Send a video link later'], 2, 'Asking the client to repeat a task confirms real understanding.'),
  multi('q11', 'Which of these make a welcome feel premium? Select all that apply.', ['Using the client’s name', 'Telling them how long it will take', 'Rushing to the paperwork first', 'Acknowledging the occasion'], [0, 1, 3], 'Name, pace and celebrating the moment.'),
  match('q12', 'Match each walkaround point with what to show', [['Driver’s door', 'Seat, mirrors and driver profile'], ['Boot', 'Powered tailgate and folding seats'], ['Front wheel', 'Tyre pressure monitoring'], ['Rear doors', 'Child-seat anchors and child locks']], 'The six-point walkaround covers the vehicle in a logical loop.'),
  tf('q13', 'Asking how the client will use the vehicle should come before you demonstrate features.', true, 'Ask before you show.'),
  order('q14', 'Order the five technology set-up steps', ['Pair the phone', 'Link the connected app', 'Save the driver profile', 'Set navigation home', 'Check understanding'], 'Each step builds on the previous one.'),
], 'Client Experience');

// ---------------------------------------------------------------- 2. Electrified powertrains
const evScenes: Scene[] = [
  { id: 's1', type: 'title', title: 'Electrified Powertrains Explained', body: 'Clients ask more questions about electrification than any other topic. This course gives you clear, accurate answers on mild hybrids, plug-in hybrids and battery electric vehicles, and how to explain charging in plain language.', animation: 'zoom' },
  { id: 's2', type: 'flipcards', title: 'Three technologies, one sentence each', animation: 'rise', cards: cards([
    ['MHEV (mild hybrid)', 'A small battery recovers energy when slowing down and helps the engine. It cannot drive on electric power alone and never needs plugging in.'],
    ['PHEV (plug-in hybrid)', 'A larger battery you charge from a socket, giving an electric-only range for short journeys, with a petrol engine for longer trips.'],
    ['BEV (battery electric)', 'Runs on electricity only, charged at home or at public chargers, with zero tailpipe emissions.'],
    ['Regenerative braking', 'When you lift off or brake, the motor acts as a generator and puts energy back into the battery.']]) },
  { id: 's3', type: 'comparison', title: 'Side by side', animation: 'slide', columns: [
    { heading: 'MHEV', points: ['No plugging in', 'Smoother stop-start', 'Lower fuel use than petrol alone'] },
    { heading: 'PHEV', points: ['Plug in at home or work', 'Electric-only for daily commutes', 'Engine for long journeys'] },
    { heading: 'BEV', points: ['Electric only', 'Home and public charging', 'Zero tailpipe emissions'] }] },
  { id: 's4', type: 'knowledge_check', title: 'Quick check', check: { prompt: 'A client says: “I don’t want to plug anything in, but I’d like better efficiency.” Which technology fits?', options: [
    { id: 'a', text: 'Mild hybrid (MHEV)', correct: true, feedback: 'Yes. An MHEV never needs plugging in.' },
    { id: 'b', text: 'Plug-in hybrid (PHEV)', feedback: 'A PHEV only delivers its benefits when it is charged regularly.' },
    { id: 'c', text: 'Battery electric (BEV)', feedback: 'A BEV must be charged.' }] } },
  { id: 's5', type: 'hotspot', title: 'Where clients charge', image_url: '/images/courses/charging.svg', animation: 'rise', hotspots: [
    { id: 'h1', x: 12, y: 40, label: 'Home AC wall box', detail: 'The most convenient and usually the cheapest way to charge: plug in overnight like a phone.' },
    { id: 'h2', x: 25, y: 58, label: 'Charging cable', detail: 'Explain which cable lives in the vehicle and how to store it after use.' },
    { id: 'h3', x: 50, y: 60, label: 'Charging port', detail: 'Show where the port is and how the charging light shows the status.' },
    { id: 'h4', x: 94, y: 45, label: 'Public rapid DC charger', detail: 'For longer journeys: DC charging is much faster than AC but usually costs more per unit.' }] },
  { id: 's6', type: 'accordion', title: 'Charging, in plain language', animation: 'rise', cards: cards([
    ['AC charging', 'Alternating current from a home wall box or destination charger. Slower, ideal overnight or while at work.'],
    ['DC rapid charging', 'Direct current from public rapid chargers. Much faster, best for long journeys.'],
    ['Charging speed tapers', 'Charging is fastest when the battery is low and slows as it fills up, to protect the battery.'],
    ['Range varies', 'Speed, temperature, climate control and load all affect real-world range. Set expectations honestly.']]) },
  { id: 's7', type: 'callout', title: 'Never guess a number', body: 'If a client asks for a range, charging time or price you are not sure of, say you will check and come back with the official figure. Accuracy builds trust; guesses destroy it.', animation: 'rise' },
  { id: 's8', type: 'steps', title: 'Explaining a PHEV to a first-time owner', animation: 'slide', cards: cards([
    ['Start with their routine', 'Ask about daily mileage and where they park overnight.'],
    ['Explain electric-first driving', 'Short daily trips can be done on battery power when charged.'],
    ['Show the charging habit', 'Plug in overnight, like a phone.'],
    ['Reassure about long trips', 'The engine takes over automatically, so there is no range anxiety.'],
    ['Agree a next step', 'Offer a test drive that includes electric-only driving.']]) },
  { id: 's9', type: 'scenario', title: 'The range question', body: 'A client asks: “Exactly how far will this go on a full charge in winter?” You do not know the official winter figure.', animation: 'rise', choices: [
    { id: 'c1', text: 'Explain what affects range, then promise to send the official figures for their typical journeys today.', feedback: 'Perfect: honest, helpful and with a clear follow-up.', best: true },
    { id: 'c2', text: 'Give a confident estimate so the client does not lose interest.', feedback: 'A wrong number damages trust when the client discovers it.' },
    { id: 'c3', text: 'Tell them range doesn’t really matter any more.', feedback: 'Dismissing a real concern feels like a sales tactic.' }] },
  { id: 's10', type: 'timeline', title: 'Life with an electrified vehicle', animation: 'slide', cards: cards([
    ['Before delivery', 'Help the client plan home charging and check their parking situation.'],
    ['Handover', 'Show the charging port, cable storage and the app’s charging schedule.'],
    ['First week', 'Courtesy call: is charging working at home? Any questions about range?'],
    ['First winter', 'Remind the client that preconditioning while plugged in protects winter range.']]) },
  { id: 's11', type: 'flipcards', title: 'Myth or fact?', animation: 'rise', cards: cards([
    ['“You can’t take a BEV through a car wash.”', 'Myth. Electric vehicles are designed to be washed like any other car.'],
    ['“A PHEV is only efficient if it is charged.”', 'Fact. Without regular charging it mostly runs on its petrol engine.'],
    ['“Rapid charging every day is ideal.”', 'Myth. Regular AC charging is gentler; rapid charging is best kept for journeys.'],
    ['“A mild hybrid needs a charging cable.”', 'Myth. A mild hybrid charges itself while driving.']]) },
  { id: 's12', type: 'knowledge_check', title: 'Quick check', check: { prompt: 'Why does charging slow down as the battery gets fuller?', options: [
    { id: 'a', text: 'To protect the battery', correct: true, feedback: 'Correct. Charging tapers to protect battery health.' },
    { id: 'b', text: 'Because the charger gets tired', feedback: 'Chargers do not slow down on their own like that.' },
    { id: 'c', text: 'It doesn’t: charging speed is always the same', feedback: 'Charging speed changes with the battery’s state of charge.' }] } },
  { id: 's13', type: 'stat', title: 'The habit that matters', stat: { value: 'Overnight', label: 'charging at home is the habit that makes plug-in ownership effortless' }, animation: 'zoom' },
  { id: 's14', type: 'bullets', title: 'Recap', animation: 'fade', bullets: ['MHEV: no plugging in; PHEV: plug in for electric daily driving; BEV: electric only', 'AC is slower and ideal overnight; DC rapid charging is for journeys', 'Range depends on speed, temperature and load', 'Never guess a figure: check and follow up', 'Start every conversation with the client’s daily routine'] },
];
const evQuiz = topic([
  mcq('q1', 'Which technology can never drive on electric power alone?', ['MHEV', 'PHEV', 'BEV', 'All of them'], 0, 'A mild hybrid assists the engine but cannot drive on electricity alone.'),
  tf('q2', 'A plug-in hybrid delivers its efficiency benefits even if it is never charged.', false, 'Without charging, a PHEV mostly runs on its petrol engine.'),
  match('q3', 'Match each technology with its description', [['MHEV', 'Small battery that helps the engine, never plugged in'], ['PHEV', 'Plug-in battery for electric daily trips plus an engine'], ['BEV', 'Electricity only, zero tailpipe emissions']], 'These are the three electrified technologies.'),
  mcq('q4', 'What is the main advantage of DC rapid charging?', ['It is always cheaper', 'It is much faster', 'It is better for the battery every day', 'It works without a cable'], 1, 'DC rapid charging is much faster, so it suits longer journeys.'),
  multi('q5', 'Which factors affect real-world range? Select all that apply.', ['Speed', 'Outside temperature', 'Climate control use', 'The colour of the vehicle'], [0, 1, 2], 'Speed, temperature, climate control and load all affect range.'),
  scen('q6', 'A client asks for an exact winter range figure you don’t know. What do you do?', ['Give a confident estimate', 'Explain what affects range and send the official figures today', 'Say range doesn’t matter', 'Change the subject to price'], 1, 'Be honest and follow up with official figures.'),
  order('q7', 'Order the conversation for explaining a PHEV to a first-time owner', ['Ask about their daily routine', 'Explain electric-first driving', 'Show the overnight charging habit', 'Reassure about long trips', 'Agree a test drive'], 'Start with the client, then build understanding and finish with a next step.'),
  tf('q8', 'Charging is fastest when the battery is low and slows as it fills up.', true, 'Charging tapers to protect the battery.'),
  mcq('q9', 'Where do most plug-in owners do most of their charging?', ['Public rapid chargers', 'At home, usually overnight', 'At the dealership', 'At petrol stations'], 1, 'Home charging overnight is the most convenient and usually the cheapest.'),
  tf('q10', 'Electric vehicles should not be taken through a car wash.', false, 'They are designed to be washed like any other vehicle.'),
  scen('q11', 'A client never wants to plug in but wants lower fuel use. What do you recommend exploring?', ['A battery electric vehicle', 'A mild hybrid', 'A plug-in hybrid', 'Nothing can help'], 1, 'A mild hybrid improves efficiency with no charging.'),
  match('q12', 'Match each charging term with its meaning', [['AC charging', 'Slower, ideal overnight or at work'], ['DC rapid charging', 'Much faster, for long journeys'], ['Regenerative braking', 'Recovers energy when slowing down'], ['Preconditioning', 'Warms or cools the vehicle while plugged in']], 'Key charging vocabulary.'),
  multi('q13', 'What should you show a client at an electrified handover? Select all that apply.', ['The charging port', 'Where the cable is stored', 'The app’s charging schedule', 'How to change the engine oil'], [0, 1, 2], 'Port, cable and charging schedule are the essentials.'),
  mcq('q14', 'What is the best first question when a client is unsure which powertrain suits them?', ['What is your budget?', 'How far do you drive on a typical day and where do you park overnight?', 'Have you heard of regenerative braking?', 'Which colour do you prefer?'], 1, 'The daily routine and parking decide which technology fits.'),
  tf('q15', 'Using a rapid DC charger every day is the best way to look after the battery.', false, 'Regular AC charging is gentler; rapid charging is best kept for journeys.'),
], 'Electrification');

// ---------------------------------------------------------------- 3. Data privacy
const privacyScenes: Scene[] = [
  { id: 's1', type: 'title', title: 'Data Privacy and Information Security', body: 'Every day you handle personal information: names, phone numbers, addresses, driving licences and finance details. This mandatory course shows how to protect it, and what to do when something goes wrong.', animation: 'zoom' },
  { id: 's2', type: 'stat', title: 'Personal data', stat: { value: 'Every client', label: 'record is personal data that the law requires us to protect' }, animation: 'zoom' },
  { id: 's3', type: 'flipcards', title: 'Key terms', animation: 'rise', cards: cards([
    ['Personal data', 'Any information that identifies a person, such as name, phone number, email, address or licence number.'],
    ['Consent', 'The client’s clear permission for a specific purpose, for example marketing messages. It can be withdrawn at any time.'],
    ['Data breach', 'Personal data lost, stolen, shared with the wrong person or accessed without permission.'],
    ['Data minimisation', 'Collect only the information you need for the stated purpose, and nothing more.']]) },
  { id: 's4', type: 'accordion', title: 'The five golden rules', animation: 'rise', cards: cards([
    ['Collect only what you need', 'Ask for the information the task requires. Do not photocopy documents “just in case”.'],
    ['Use approved systems', 'Store client data in the CRM and dealer systems only, never on personal phones or apps.'],
    ['Lock it away', 'Lock printed documents in cabinets and shred them when no longer required.'],
    ['Share carefully', 'Check identity before discussing an account, and never forward client data to personal email.'],
    ['Report quickly', 'Report a suspected breach to the privacy officer immediately, and at the latest within 24 hours.']]) },
  { id: 's5', type: 'knowledge_check', title: 'Quick check', check: { prompt: 'A colleague asks you to WhatsApp a client’s driving licence photo to them. What do you do?', options: [
    { id: 'a', text: 'Decline and share it through the approved dealer system instead', correct: true, feedback: 'Correct. Personal messaging apps are not approved for client data.' },
    { id: 'b', text: 'Send it and delete it straight afterwards', feedback: 'Copies remain on both phones and backups. Use approved systems.' },
    { id: 'c', text: 'Send it only if the colleague is a manager', feedback: 'Seniority does not make a personal app safe.' }] } },
  { id: 's6', type: 'comparison', title: 'Safe and unsafe', animation: 'slide', columns: [
    { heading: 'Safe', points: ['Locking your screen when you step away', 'Using the CRM to record client details', 'Shredding old copies'] },
    { heading: 'Unsafe', points: ['Leaving documents on the desk overnight', 'Sharing logins with a colleague', 'Sending client data to personal email'] }] },
  { id: 's7', type: 'steps', title: 'What to do if you suspect a breach', animation: 'slide', cards: cards([
    ['Stop', 'Do not try to cover it up or fix it yourself.'],
    ['Contain', 'If you can, stop further loss: recall the email, retrieve the document, lock the device.'],
    ['Report', 'Tell the privacy officer immediately, and within 24 hours at the latest.'],
    ['Record', 'Note what happened, when, and what data was involved.'],
    ['Cooperate', 'Support the investigation and follow the agreed actions.']]) },
  { id: 's8', type: 'scenario', title: 'The wrong recipient', body: 'You email a finance quotation to the wrong client, who has a similar name. You realise a minute later.', animation: 'rise', choices: [
    { id: 'c1', text: 'Try to recall the email and report it to the privacy officer straight away.', feedback: 'Right. Contain, then report immediately.', best: true },
    { id: 'c2', text: 'Say nothing: it was only one email.', feedback: 'Every breach must be reported, however small.' },
    { id: 'c3', text: 'Ask the wrong recipient to delete it and leave it there.', feedback: 'Asking them to delete it helps, but you must still report it.' }] },
  { id: 's9', type: 'timeline', title: 'Client requests', animation: 'slide', cards: cards([
    ['Day 0', 'A client asks to see or correct the data we hold about them.'],
    ['Within 2 working days', 'Forward the request to the privacy officer.'],
    ['Next', 'The privacy officer verifies identity and coordinates the response.'],
    ['Always', 'Never delete or change records yourself without the agreed process.']]) },
  { id: 's10', type: 'callout', title: 'Consent is specific', body: 'A client agreeing to a test-drive booking has not agreed to marketing. Only send marketing messages to clients who have opted in, and record their choice in the CRM.', animation: 'rise' },
  { id: 's11', type: 'knowledge_check', title: 'Quick check', check: { prompt: 'How long can you wait before reporting a suspected breach?', options: [
    { id: 'a', text: 'Report immediately, within 24 hours at the latest', correct: true, feedback: 'Yes. Speed limits the harm.' },
    { id: 'b', text: 'Until you are sure it is a breach', feedback: 'Report suspected breaches too; the privacy officer decides.' },
    { id: 'c', text: 'Within a month', feedback: 'Far too late.' }] } },
  { id: 's12', type: 'quote', title: 'Remember', body: 'If you would not want it to happen to your own data, don’t let it happen to a client’s.', animation: 'fade' },
  { id: 's13', type: 'bullets', title: 'Recap', animation: 'fade', bullets: ['Collect only what you need and use approved systems', 'Never use personal phones, apps or email for client data', 'Lock away and shred paper records', 'Report a suspected breach immediately, within 24 hours at the latest', 'Forward data requests within 2 working days', 'Marketing needs specific consent'] },
];
const privacyQuiz = topic([
  mcq('q1', 'Which of these is personal data?', ['A vehicle’s paint colour', 'A client’s mobile number', 'The showroom opening hours', 'A model’s fuel type'], 1, 'Anything that identifies a person is personal data.'),
  multi('q2', 'Which of these are approved ways to store client data? Select all that apply.', ['The CRM', 'Dealer management system', 'Personal WhatsApp', 'Personal email'], [0, 1], 'Only approved systems.'),
  tf('q3', 'It is fine to send client documents through a personal messaging app if you delete them afterwards.', false, 'Copies remain on devices and backups.'),
  order('q4', 'Put the breach steps in the right order', ['Stop', 'Contain', 'Report to the privacy officer', 'Record what happened', 'Cooperate with the investigation'], 'Stop, contain, report, record, cooperate.'),
  mcq('q5', 'When must a suspected breach be reported to the privacy officer?', ['Immediately, within 24 hours at the latest', 'Within 7 days', 'At the next team meeting', 'Only if a client complains'], 0, 'Report immediately, at the latest within 24 hours.'),
  scen('q6', 'You email a quotation to the wrong client. What should you do first?', ['Nothing', 'Try to recall it and report it straight away', 'Wait to see if the client mentions it', 'Delete it from your sent items'], 1, 'Contain, then report immediately.'),
  match('q7', 'Match each term with its meaning', [['Personal data', 'Information that identifies a person'], ['Consent', 'Clear permission for a specific purpose'], ['Data breach', 'Data lost, stolen or shared wrongly'], ['Data minimisation', 'Collecting only what you need']], 'Key data-privacy vocabulary.'),
  tf('q8', 'A client who booked a test drive has automatically agreed to marketing messages.', false, 'Consent is specific: marketing needs its own opt-in.'),
  mcq('q9', 'Within how many working days should a client’s request to see their data be forwarded to the privacy officer?', ['2', '10', '30', 'There is no deadline'], 0, 'Forward data requests within 2 working days.'),
  multi('q10', 'Which actions protect printed documents? Select all that apply.', ['Locking them in cabinets', 'Shredding them when no longer needed', 'Leaving them face down on the desk', 'Taking them home to finish work'], [0, 1], 'Lock away and shred.'),
  scen('q11', 'A caller says they are a client’s spouse and asks for the finance details. What do you do?', ['Share them: spouses usually know anyway', 'Verify identity and authority before discussing the account', 'Email the details to them', 'Ask them to call back later and then share them'], 1, 'Always check identity and authority first.'),
  tf('q12', 'You should report a suspected breach even if you are not sure it is one.', true, 'The privacy officer decides; you report.'),
  mcq('q13', 'What does “data minimisation” mean in practice?', ['Deleting all data after a sale', 'Collecting only the information needed for the purpose', 'Storing data in small files', 'Sharing data with fewer colleagues'], 1, 'Collect only what you need.'),
  match('q14', 'Match each situation with the right action', [['Stepping away from your desk', 'Lock your screen'], ['Old printed quotations', 'Shred them'], ['A colleague asks for your login', 'Refuse: never share logins'], ['A suspected breach', 'Report it immediately']], 'Everyday security habits.'),
], 'Compliance');

export const FLAGSHIP: Flagship[] = [
  { code: 'F-HND', title: 'The Art of the Luxury Handover', description: 'Prepare, deliver and follow up a handover clients remember: walkaround hotspots, technology set-up, problem handling and the first 90 days.', topic: 'Client Experience', tags: ['handover', 'client experience', 'ownership'], roles: ['client_experience', 'sales_consultant'], minutes: 25, bonusXp: 75, badgeKey: 'catalogue_finisher', catalogue: 'C3',
    content: { scenes: handoverScenes, quiz: { pass_mark: 75, shuffle: true, time_limit_sec: 600, questions: handoverQuiz }, sources: [{ ref: 'S1', excerpt: 'Client Handover Standards (sample training guide)', location: 'Course notes' }] } },
  { code: 'F-EV', title: 'Electrified Powertrains Explained', description: 'MHEV, PHEV and BEV in plain language, charging explained with an interactive charging map, myth-busting flip cards and the conversations clients actually have.', topic: 'Electrification', tags: ['electrification', 'product', 'charging'], roles: ['sales_consultant', 'service_advisor'], minutes: 25, bonusXp: 75, catalogue: 'C2',
    content: { scenes: evScenes, quiz: { pass_mark: 75, shuffle: true, time_limit_sec: 600, questions: evQuiz }, sources: [{ ref: 'S1', excerpt: 'Electrification product training (sample)', location: 'Course notes' }] } },
  { code: 'F-DPS', title: 'Data Privacy and Information Security', description: 'The mandatory essentials: personal data, consent, the five golden rules, what to do when something goes wrong and how to handle client requests.', topic: 'Compliance', tags: ['compliance', 'privacy', 'mandatory'], minutes: 20, bonusXp: 50, catalogue: 'C7',
    content: { scenes: privacyScenes, quiz: { pass_mark: 80, shuffle: true, time_limit_sec: 540, questions: privacyQuiz }, sources: [{ ref: 'S1', excerpt: 'Data protection policy (sample)', location: 'Course notes' }] } },
  ...JLR,
];
