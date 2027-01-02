// The viral formats: their sample words, and when each shot shows. Pure data and maths, no DOM.
//
// A format is a list of shots. `plan` returns them in order as { s: seconds, photo, shows, ... }, where
// `shows` names the text box a shot answers to. How each one looks is in viral.js.

import { clamp } from './motion.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// "left | right", for lines that hold two things.
const pair = line => {
  const [a, ...rest] = line.split('|');
  return [a.trim(), rest.join('|').trim()];
};
// "Name: words", for lines someone says.
const spoken = line => {
  const at = line.indexOf(':');
  return at < 0 ? ['', line] : [line.slice(0, at).trim(), line.slice(at + 1).trim()];
};
const numberIn = text => Number(text.replace(/[^\d.]/g, '')) || 0;

// One shot a line, each with its own photo, then a last one for the closing words.
const eachLine = (s, last, extra = () => ({})) => ({ lines, end, count }) => [
  ...lines.map((text, i) => ({ s, photo: i % count, shows: 'lines', text, line: i, ...extra(text, i) })),
  ...(end ? [{ s: last, photo: Math.min(lines.length, count - 1), shows: 'end', text: end, closing: true }] : []),
];
const aLine = ({ lines, end }) => lines.length + (end ? 1 : 0);
// Two photos a line.
const twoALine = ({ lines }) => lines.length * 2;

// One shot a photo, with the lines spread along them.
const eachPhoto = s => ({ lines, count }) => Array.from({ length: count }, (_, i) => {
  const line = Math.min(lines.length - 1, Math.floor(i * lines.length / count));
  return { s, photo: i, shows: 'lines', text: lines[line] ?? '', line };
});

// `sample` orders the starter photos: 0 canyon, 1 beach, 2 rooftop, 3 meadow, 4 tyres, 5 bikes, 6 water, 7 arcade.
// `needs` gives an exact number of photos, `best` a range. Set one of them.
export const FORMATS = {
  velocity: {
    name: 'Velocity cuts', note: 'Speed ramps and punch-in transitions', group: 'video', sample: [5, 7, 2, 6], best: [1, 10],
    words: { head: '', lines: 'MOVE\nFASTER\nSTAY\nWILD', end: '' },
    labels: { lines: 'Beat captions' }, plan: eachPhoto(1.6),
  },
  diary: {
    name: 'Travel diary', note: 'Cinematic mini vlog with film borders', group: 'video', sample: [0, 3, 1, 2], best: [1, 8],
    words: { head: 'A weekend away', lines: 'the open road\ngolden hour\nby the sea\ncity lights', end: '' },
    labels: { head: 'Film title', lines: 'Scene captions' }, plan: eachPhoto(3.2),
  },
  pulse: {
    name: 'Beat montage', note: 'Fast cuts with a rhythmic zoom and progress bars', group: 'video', sample: [0, 5, 7, 3, 1, 6, 2, 4], best: [1, 16],
    words: { head: '', lines: 'GOOD DAYS\nLATE NIGHTS', end: '' },
    labels: { lines: 'Beat captions' }, plan: eachPhoto(.85),
  },
  /* ---------- the first set ---------- */
  pov: {
    name: 'POV', note: 'One line, then the reaction', group: 'friends', sample: [7, 5, 1], best: [2, 6],
    words: { head: 'POV: you said “just one game”', lines: '9:00 pm\n1:00 am\nthe sun is up', end: '' },
    labels: { head: 'POV line', lines: 'Small captions, spread over the photos' },
    plan: eachPhoto(2.2),
  },
  skit: {
    name: 'Two-sided skit', note: 'You play both people', group: 'friends', sample: [2, 6, 7, 5], needs: aLine,
    words: { head: 'planning a trip with friends', lines: 'Me: so we leave at 6 am\nThem: 6 am sounds perfect\nMe: it is 11. where are you\nThem: just getting in the shower', end: '' },
    labels: { head: 'Situation', lines: 'Lines, written as Name: words' },
    plan: eachLine(2.2, 1.6, text => ({ who: spoken(text)[0], text: spoken(text)[1] })),
  },
  headline: {
    name: 'Breaking news', note: 'A headline, then both sides', group: 'friends', sample: [5, 5, 2, 0], needs: words => aLine(words) + 1,
    words: { head: 'Local friends finally make it out of the group chat', lines: 'Witness: I thought it was a joke\nOrganiser: it took nine months\nExperts say it may never happen again', end: '' },
    labels: { head: 'Headline', lines: 'Reports, as Name: words' },
    plan: ({ head, lines, count }) => [
      { s: 2.8, photo: 0, shows: 'head', text: head, paper: true },
      ...lines.map((line, i) => ({ s: 2.2, photo: (i + 1) % count, shows: 'lines', line: i, who: spoken(line)[0], text: spoken(line)[1] })),
    ],
  },
  series: {
    name: 'Day 1, Day 2…', note: 'Same shot, new number', group: 'recap', sample: [7, 5, 0, 1], needs: aLine,
    words: { head: 'saying yes to everything', lines: 'arcade after work\ncycled the whole city\njumped off a very small cliff\nswam at sunset', end: '' },
    labels: { head: 'What the series is', lines: 'One line for each day' },
    plan: eachLine(1.9, 1.6),
  },
  beforeafter: {
    name: 'Before and after', note: 'Wipe to the result', group: 'reveal', sample: [7, 5, 4, 0, 1], best: [3, 7],
    words: { head: 'Can one summer fix a boring year?', lines: 'say yes\nget outside\nbring everyone', end: 'After' },
    labels: { head: 'Question', lines: 'Steps in between', end: 'Label on the result' },
    plan: ({ head, lines, end, count }) => [
      { s: 2.2, photo: 0, shows: 'head', text: head, before: true },
      ...Array.from({ length: Math.max(0, count - 2) }, (_, i) => ({ s: .8, photo: i + 1, shows: 'lines', text: lines[i % (lines.length || 1)] ?? '', line: i })),
      { s: 3, photo: count - 1, was: Math.max(0, count - 2), shows: 'end', text: end, closing: true },
    ],
  },
  lesson: {
    name: 'Micro-lesson', note: 'One idea, built up line by line', group: 'lists', sample: [2, 3, 6], best: [1, 3],
    words: { head: 'How to get a good group photo', lines: 'Count to three, shoot on two\nTell them the last one was bad\nKeep the one where someone laughs', end: 'save this for the next trip' },
    labels: { head: 'What it teaches', lines: 'Steps', end: 'Last line' },
    plan: ({ head, lines, end, count }) => [
      { s: 1.4, photo: 0, shows: 'head', text: head, shown: 0 },
      ...lines.map((text, i) => ({ s: 1.8, photo: Math.floor(i * count / lines.length), shows: 'lines', text, line: i, shown: i + 1 })),
      { s: 1.8, photo: count - 1, shows: 'end', text: end, shown: lines.length, closing: true },
    ],
  },
  versus: {
    name: 'This vs that', note: 'Two photos, one winner', group: 'versus', sample: [7, 0, 5, 4, 2, 1], needs: twoALine,
    words: { head: 'cheap fun vs big plans', lines: 'arcade tokens | a flight to the desert\nborrowed bikes | an old tyre*\nrooftop at home* | beach at sunset', end: '' },
    labels: { head: 'Title', lines: 'Pairs as this | that. End the winner with *' },
    plan: ({ lines, count }) => lines.map((line, i) => {
      const sides = pair(line), won = sides.findIndex(side => side.endsWith('*'));
      return { s: 2.8, photo: i * 2 % count, other: (i * 2 + 1) % count, shows: 'lines', line: i, sides: sides.map(side => side.replace(/\*$/, '').trim()), winner: won < 0 ? 1 : won };
    }),
  },
  stat: {
    name: 'Shock number', note: 'Big numbers count up', group: 'lists', sample: [4, 6, 2], needs: aLine,
    words: { head: 'my year in numbers', lines: '1284 | photos taken\n6 | posted\n1 | I will never delete', end: '' },
    labels: { head: 'Small title', lines: 'Numbers as 1284 | what it counts' },
    plan: eachLine(2.3, 1.6, text => {
      const [figure, label] = pair(text);
      return { figure, value: numberIn(figure), text: label };
    }),
  },
  cliffhanger: {
    name: 'Cliffhanger', note: 'Blurred until the end', group: 'reveal', sample: [1], best: [1, 3],
    words: { head: 'I didn’t expect this to work', lines: 'we had one try\nnobody had practised\nand the light was going', end: 'first take.' },
    labels: { head: 'Opening line', lines: 'What builds it up', end: 'Words on the reveal' },
    plan: ({ head, lines, end, count }) => [
      { s: 1.8, photo: 0, shows: 'head', text: head, hidden: 1 },
      ...lines.map((text, i) => ({ s: 1.4, photo: 0, shows: 'lines', text, line: i, hidden: 1 - (i + 1) / (lines.length + 1) })),
      { s: .5, black: true, photo: 0, text: '' },
      ...Array.from({ length: count }, (_, i) => ({ s: i === count - 1 ? 2.4 : 1.2, photo: i, shows: 'end', text: end, closing: true })),
    ],
  },
  price: {
    name: 'Guess the price', note: 'The tag spins, then stops', group: 'reveal', sample: [5, 7, 0], needs: aLine,
    words: { head: 'guess what this cost', lines: 'bikes for the whole day | $15\narcade until closing | $24\none jump in the desert | $0', end: '' },
    labels: { head: 'Question', lines: 'Things as what it is | price' },
    plan: eachLine(3, 1.6, text => {
      const [thing, price] = pair(text);
      return { text: thing, price };
    }),
  },
  waitfor: {
    name: 'Wait for it', note: 'A countdown to the payoff', group: 'reveal', sample: [2, 6], best: [2, 5],
    words: { head: 'wait for it…', lines: '', end: 'grandpa was armed' },
    labels: { head: 'Text while they wait', end: 'Words on the payoff' },
    plan: ({ head, end, count }) => [
      { s: 4.5, photo: 0, shows: 'head', text: head, waiting: true },
      ...Array.from({ length: Math.max(1, count - 1) }, (_, i) => ({ s: i === count - 2 || count < 2 ? 2.4 : .8, photo: Math.min(count - 1, i + 1), shows: 'end', text: end, closing: true, first: !i })),
    ],
  },
  list: {
    name: 'Faceless list', note: 'Big numbers, moving captions', group: 'lists', sample: [1, 5, 2, 7], needs: words => aLine(words) + 1,
    words: { head: '3 things that saved my year', lines: 'Getting outside before looking at a screen\nSaying yes before I had a reason not to\nCalling friends instead of liking their posts', end: '' },
    labels: { head: 'Title', lines: 'One line for each thing' },
    plan: ({ head, lines, count }) => [
      { s: 2, photo: 0, shows: 'head', text: head },
      ...lines.map((text, i) => ({ s: 2.8, photo: (i + 1) % count, shows: 'lines', text, line: i, number: i + 1 })),
    ],
  },
  splitscreen: {
    name: 'Wrong vs right', note: 'Side by side, marked', group: 'versus', sample: [2, 0, 7, 3], needs: twoALine,
    words: { head: 'how to pose', lines: 'everyone stands still | everyone jumps\nlook at the camera | forget the camera', end: '' },
    labels: { head: 'Title', lines: 'Pairs as wrong way | right way' },
    plan: ({ lines, count }) => lines.map((line, i) => ({ s: 3, photo: i * 2 % count, other: (i * 2 + 1) % count, shows: 'lines', line: i, sides: pair(line) })),
  },
  silent: {
    name: 'Silent day', note: 'Slow shots and a clock', group: 'calm', sample: [5, 2, 4, 1], best: [4, 10],
    words: { head: '', lines: '09:10 | out the door\n13:30 | found everyone\n17:45 | last of the sun\n19:20 | nobody wanted to go', end: '' },
    labels: { lines: 'Captions as time | what happens' },
    plan: ({ lines, count }) => eachPhoto(2.6)({ lines, count }).map(shot => ({ ...shot, clock: pair(shot.text)[1] ? pair(shot.text)[0] : '', text: pair(shot.text)[1] || shot.text })),
  },
  loop: {
    name: 'Endless loop', note: 'The end is the beginning', group: 'calm', sample: [1, 0, 3, 4, 5], best: [4, 9],
    words: { head: 'one more time', lines: '', end: '' },
    labels: { head: 'Text that stays' },
    plan: ({ head, count }) => Array.from({ length: count }, (_, i) => ({ s: 1.4, photo: i, next: (i + 1) % count, shows: 'head', text: head })),
  },
  greenscreen: {
    name: 'React to a post', note: 'You, in front of the photo', group: 'friends', sample: [7, 0, 4, 5], needs: words => aLine(words) + 1,
    words: { head: '@bestfriend', lines: 'who let them do this\nno helmets. no shoes. no plan.\nok but I want to go', end: '' },
    labels: { head: 'Name on the post', lines: 'What you say. Photo 1 is you' },
    plan: ({ lines, count }) => lines.map((text, i) => ({ s: 2.3, photo: count > 1 ? 1 + i % (count - 1) : 0, you: 0, shows: 'lines', text, line: i })),
  },
  interview: {
    name: 'Street interview', note: 'Best answer first', group: 'recap', sample: [6, 2, 5, 0],
    words: { head: 'What is the best thing you did this year?', lines: 'I ambushed my own grandchildren\nwe finally all lived in one city\nI learned to ride like this\nI quit, then I jumped', end: '' },
    labels: { head: 'Question', lines: 'Answers, the best one first' },
    needs: ({ lines }) => lines.length,
    plan: ({ head, lines, count }) => lines.flatMap((text, i) => [
      { s: 2.2, photo: i % count, shows: 'lines', text, line: i },
      ...(i ? [] : [{ s: 2, photo: i % count, shows: 'head', text: head, question: true }]),
    ]),
  },
  levels: {
    name: '3 levels', note: 'Easy, medium, impossible', group: 'versus', sample: [2, 5, 0], needs: aLine,
    words: { head: 'levels of taking a photo', lines: 'Easy: stand there\nMedium: do not crash\nImpossible: both of you, mid-air', end: '' },
    labels: { head: 'Title', lines: 'Levels, as Name: words' },
    plan: ({ lines, count }) => lines.map((line, i) => ({ s: 2.4, photo: i % count, shows: 'lines', line: i, of: lines.length, who: spoken(line)[0], text: spoken(line)[1] })),
  },

  /* ---------- added for the trends of December 2026 ---------- */
  months: {
    name: 'Twelve random days', note: '“I haven’t done much this year”', group: 'recap', sample: [2, 7, 5, 0, 3, 1, 4, 6], best: [12, 12],
    words: { head: 'I feel like I haven’t done much this year', lines: MONTHS.map(month => `a random day in ${month}`).join('\n'), end: 'oh.' },
    labels: { head: 'Opening line', lines: 'One caption for each clip', end: 'Last line' },
    plan: ({ head, lines, end, count }) => [
      { s: 2, photo: 0, shows: 'head', text: head, opening: true },
      ...lines.map((text, i) => ({ s: 1.1, photo: i % count, shows: 'lines', text, line: i })),
      { s: 1.6, photo: (Math.max(1, lines.length) - 1) % count, shows: 'end', text: end, closing: true },
    ],
  },
  inside: {
    name: 'Photo in a photo', note: 'Fall into the next one, forever', group: 'calm', sample: [2, 1, 5, 3, 0, 4, 6, 7], best: [8, 12],
    words: { head: '2026', lines: '', end: '' },
    labels: { head: 'Text that stays' },
    plan: ({ head, count }) => Array.from({ length: count }, (_, i) => ({ s: 1.5, photo: i, shows: 'head', text: head })),
  },
  babyfaces: {
    name: 'Losing our baby faces', note: 'Oldest photo to newest', group: 'recap', sample: [3, 4, 7, 5, 2, 0, 6], best: [8, 15],
    words: { head: 'losing our baby faces together', lines: '2006\n2010\n2015\n2018\n2021\n2026\n2066', end: '' },
    labels: { head: 'Text that stays', lines: 'Years, spread over the photos' },
    plan: ({ lines, count }) => eachPhoto(.6)({ lines, count }).map((shot, i) => ({ ...shot, s: i === count - 1 ? 2.2 : i ? .6 : 1.2, age: count > 1 ? i / (count - 1) : 1 })),
  },
  slowmo: {
    name: 'Slow-motion moment', note: 'Everything drifts but you', group: 'calm', sample: [1, 4, 0], best: [2, 5],
    words: { head: '', lines: 'everyone was in a hurry\nand I just wanted\nto stay in this one', end: '' },
    labels: { lines: 'Lines, spread over the photos' },
    plan: eachPhoto(3.2),
  },
  leaving: {
    name: 'Leaving behind', note: 'Each one gets crossed out', group: 'recap', sample: [7, 2, 4, 0], best: [1, 4],
    words: { head: 'things I’m leaving behind in 2026', lines: 'saying “we should hang out”\nreplying in my head\nphotos nobody ever sees\nwaiting for the right time', end: 'see you in 2027' },
    labels: { head: 'Title', lines: 'Things to cross out', end: 'Last line' },
    plan: ({ head, lines, end, count }) => [
      { s: 1.4, photo: 0, shows: 'head', text: head, shown: 0 },
      ...lines.map((text, i) => ({ s: 1.7, photo: Math.min(count - 1, Math.floor(i * count / lines.length)), shows: 'lines', text, line: i, shown: i + 1 })),
      { s: 1.8, photo: count - 1, shows: 'end', text: end, shown: lines.length, closing: true },
    ],
  },
  vision: {
    name: 'Vision vs reality', note: 'The pin board, then the truth', group: 'versus', sample: [1, 6, 0, 7, 3, 5], needs: twoALine,
    words: { head: '', lines: 'calm beach mornings | this\ntravel more | same arcade, 40 times\nget fit | define “fit”', end: '' },
    labels: { lines: 'Pairs as vision | reality' },
    plan: ({ lines, count }) => lines.flatMap((line, i) => pair(line).map((text, side) => ({ s: side ? 1.6 : 1.4, photo: (i * 2 + side) % count, shows: 'lines', text, line: i, real: Boolean(side) }))),
  },
  mission: {
    name: 'Game mission', note: 'Your errands as a video game', group: 'friends', sample: [5, 7, 2, 6], needs: aLine,
    words: { head: 'Get everyone in one place', lines: 'Steal nothing. Rent bikes.\nWin back your dignity\nFind the others', end: 'MISSION PASSED' },
    labels: { head: 'Mission name', lines: 'Objectives', end: 'Last screen' },
    plan: eachLine(1.7, 3),
  },
  copypose: {
    name: 'Copy the pose', note: 'A pose lands, you copy it', group: 'versus', sample: [3, 0, 4, 1, 5, 2], needs: twoALine,
    words: { head: 'copy the pose', lines: '9/10 | knees could be higher\n10/10 | no notes\n2/10 | did you even try', end: '' },
    labels: { head: 'Title', lines: 'Scores as 9/10 | comment' },
    plan: ({ lines, count }) => lines.map((line, i) => ({ s: 3, photo: i * 2 % count, other: (i * 2 + 1) % count, shows: 'lines', line: i, score: pair(line)[0], text: pair(line)[1] })),
  },
  languages: {
    name: 'What languages?', note: 'Each one walks in on the beat', group: 'friends', sample: [7, 5, 2, 6], needs: aLine,
    words: { head: 'what languages do you speak?', lines: 'button mashing | 5\nno hands | 4\none more photo | 5\nsharing nicely | 1', end: '' },
    labels: { head: 'Question', lines: 'As language | level from 1 to 5' },
    plan: eachLine(1.8, 1.6, text => ({ text: pair(text)[0], level: clamp(Math.round(numberIn(pair(text)[1])), 0, 5) })),
  },
  business: {
    name: 'Like I’m not busy', note: 'One walk, one long list', group: 'friends', sample: [5], best: [1, 2],
    words: { head: 'me on a little ride like I don’t have', lines: '43 unread emails\na dentist to call back\nlaundry from last week\na deadline, today\nfriends asking “are you ok?”', end: '' },
    labels: { head: 'First line', lines: 'What you are avoiding' },
    plan: ({ head, lines, count }) => [
      { s: 1.6, photo: 0, shows: 'head', text: head, shown: 0 },
      ...lines.map((text, i) => ({ s: i === lines.length - 1 ? 2.8 : 1.2, photo: Math.floor(i * count / lines.length), shows: 'lines', text, line: i, shown: i + 1 })),
    ],
  },
  study: {
    name: 'A study I made up', note: 'Very serious science', group: 'friends', sample: [2, 1], best: [1, 3],
    words: { head: 'A study I just made up', lines: 'people who say yes | 97\npeople who say maybe | 31\npeople who say “next week” | 2', end: 'Go out with your friends.' },
    labels: { head: 'Paper title', lines: 'Results as who | percent', end: 'Conclusion' },
    plan: ({ head, lines, end, count }) => [
      { s: 1.8, photo: 0, shows: 'head', text: head },
      { s: 2.8, photo: Math.min(1, count - 1), shows: 'lines', bars: true },
      { s: 2.4, photo: count - 1, shows: 'end', text: end, bars: true, closing: true },
    ],
  },
  money: {
    name: 'Where did it go?', note: 'Tap, tap, tap, receipt', group: 'lists', sample: [7, 5, 2, 6], needs: ({ lines }) => lines.length,
    words: { head: 'where did all your money go?', lines: 'arcade tokens | $24\nbikes, again | $15\nrooftop snacks | $38\nwater pistols | $52', end: 'worth it' },
    labels: { head: 'Question', lines: 'As what | price', end: 'Under the total' },
    plan: ({ head, lines, end, count }) => [
      ...lines.map((line, i) => ({ s: 1.5, photo: i % count, shows: i ? 'lines' : 'head', line: i, shown: i + 1 })),
      { s: 2.6, photo: (Math.max(1, lines.length) - 1) % count, shows: 'end', text: end, shown: lines.length, closing: true },
    ],
  },
};

export const GROUPS = {
  video: 'Video edits', reels: 'Insta viral reels', classic: 'Basic photo templates',
  friends: 'Funny with friends',
  versus: 'This or that',
  reveal: 'Big reveal',
  lists: 'Lists and numbers',
  recap: 'Year recap',
  calm: 'Calm and cinematic',
};
// The templates that come with their own song, listed in tracks/tracks.json.
const REELS = ['remember', 'goodbye', 'theend', 'rewind', 'wordcut', 'collage', 'bigyear', 'chapter', 'finale', 'flight', 'frontpage'];
export const groupOf = template => FORMATS[template]?.group ?? (REELS.includes(template) ? 'reels' : 'classic');
export const FIELDS = ['head', 'lines', 'end'];

// The words a format shows: the visitor's own where they changed them, the sample ones elsewhere.
export const wordsOf = settings => ({ ...FORMATS[settings.template].words, ...settings.formats?.[settings.template] });

const parsed = settings => {
  const words = wordsOf(settings);
  return { head: words.head.trim(), end: words.end.trim(), lines: words.lines.split('\n').map(line => line.trim()).filter(Boolean) };
};

// Every shot with the moment it starts. Lengths are whole or half beats, so cuts fall on the music.
// A shot is stretched as its photo asks, or as the other photo in it does.
export function shotsOf(count, settings) {
  const words = parsed(settings), half = 30 / settings.bpm;
  let at = 0;
  let plan = FORMATS[settings.template].plan({ ...words, count });
  // Every line deleted: the photo still shows.
  if (!plan.length) plan = [{ s: 2, photo: 0, shows: 'lines', text: '', sides: ['', ''], other: 0, next: 0, you: 0 }];
  const holds = settings.holds ?? [], stretch = ({ photo, other, black }) => (black ? 1 : [holds[photo], holds[other]].find(hold => hold && hold !== 1) ?? 1);
  const shots = plan.map(shot => {
    const beats = Math.max(1, Math.round(shot.s / half));
    const length = Math.max(1, Math.round(beats * stretch(shot))) * half, from = at;
    at += length;
    return { ...shot, from, length };
  });
  return { shots, words, total: at };
}

// The shot at `time`: how long it has been up in seconds, and how far through it is from 0 to 1.
export function shotAt(time, count, settings) {
  const { shots, words, total } = shotsOf(count, settings);
  const index = Math.max(0, shots.findLastIndex(shot => shot.from <= time + 1e-6));
  const shot = shots[index], since = clamp(time - shot.from, 0, shot.length);
  return { ...shot, index, shots, words, total, since, u: since / shot.length };
}

export const formatLength = (count, settings) => shotsOf(count, settings).total;

// How many photos the words ask for, or null when any number in `best` suits.
export const formatNeeds = settings => FORMATS[settings.template].needs?.(parsed(settings)) ?? null;

// The moment that shows a text box, or null if nothing does.
export function formatMoment(field, count, settings) {
  const shots = shotsOf(count, settings).shots.filter(shot => shot.shows === field);
  // The head often stays up all the way through, so any moment shows it.
  const shot = shots[Math.min(shots.length - 1, field === 'lines' ? 1 : 0)];
  return shot ? shot.from + shot.length * .7 : field === 'head' ? .8 : null;
}

// When photo `index` first shows.
export function formatStart(index, count, settings) {
  return shotsOf(count, settings).shots.find(shot => shot.photo === index || shot.other === index)?.from ?? 0;
}
