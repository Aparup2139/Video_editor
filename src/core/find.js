// Finding a template: by words, and by how many photos there are. No DOM.

import { FORMATS, GROUPS, formatNeeds, groupOf } from './formats.js';
import { photosNeeded } from './timelines.js';
import { photoGap } from './tips.js';

// Other words people may search for, beyond the name, the note and the sample words.
const ALSO = {
  velocity: 'slow motion speed ramp edit', diary: 'cinematic travel vlog trip film', pulse: 'beat sync montage music rhythm',
  zoom: 'infinite nested calm travel', polaroid: 'print table retro memories', beat: 'fast music party', magazine: 'cover fashion editorial',
  remember: 'year recap movie credits', goodbye: 'farewell year recap retro film', theend: 'movie credits year recap', rewind: 'year recap tape vhs calendar months',
  wordcut: 'lyrics song captions fast', collage: 'scrapbook friends many photos', bigyear: 'travel trip recap letters montage', chapter: 'the end movie film credits tunnel recap', finale: 'season wrap goodnight collage pile friends recap', flight: 'travel trip recap airplane plane city words zoom', frontpage: 'newspaper headline news goodbye welcome new year credits recap',
  pov: 'reaction funny relatable', skit: 'comedy funny chat dialogue friends', headline: 'news newspaper funny', series: 'challenge daily habit progress',
  beforeafter: 'transformation glow up makeover results', lesson: 'tutorial how to tips teach education', versus: 'compare comparison battle choose',
  stat: 'numbers statistics data year recap', cliffhanger: 'suspense mystery reveal', price: 'cost money quiz game shopping', waitfor: 'suspense countdown surprise reveal',
  list: 'top tips voiceover', splitscreen: 'mistakes tips compare do dont', silent: 'vlog aesthetic calm day in my life', loop: 'infinite seamless satisfying',
  greenscreen: 'react comment opinion', interview: 'question answer vox pop people', levels: 'difficulty challenge ranking',
  months: 'year recap calendar', inside: 'infinite zoom nested', babyfaces: 'childhood growing up kids family friends', slowmo: 'cinematic emotional calm',
  leaving: 'new year resolutions list goals', vision: 'new year goals expectation funny', mission: 'gta video game gaming', copypose: 'challenge friends score funny',
  languages: 'skills cv funny friends', business: 'busy walk work funny', study: 'research science chart paper funny', money: 'shopping receipt spending budget',
};

const plain = text => text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f’'“”"…]/g, '');

// Whether every word typed begins a word somewhere in the template's description.
export function matches(query, template, name, note) {
  const format = FORMATS[template];
  const words = plain([name, note, ALSO[template] ?? '', GROUPS[groupOf(template)], format?.words.head ?? ''].join(' ')).split(/[^\p{L}\p{N}]+/u);
  return plain(query).split(/[^\p{L}\p{N}]+/u).filter(Boolean).every(typed => words.some(word => word.startsWith(typed)));
}

const CLOSEST = 6;

// The templates that suit `count` photos, or the closest few when none does.
export function fitting(templates, count, settings) {
  const gaps = templates.map(template => {
    const own = { ...settings, template };
    return { template, gap: photoGap(template, count, template === 'wordcut' ? photosNeeded(own) : FORMATS[template] && formatNeeds(own)) };
  });
  const exact = gaps.filter(({ gap }) => !gap);
  const found = exact.length ? exact : gaps.sort((a, b) => a.gap - b.gap).slice(0, CLOSEST);
  return { exact: exact.length > 0, templates: found.map(({ template }) => template) };
}
