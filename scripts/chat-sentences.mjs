// Test sentences for the chat's fact check, used by check-code.mjs. Built from patterns for every website and plan, in January and
// February 2027, each with a known answer: say(isWrong, date, sentence). Prices come from packages.ts.
// This checks the sums only, for every pair; which plan fits which website is the plan picker's rule and has its own checks.
import { build, care } from '../src/data/packages.ts';

const january = new Date('2027-01-20T12:00:00+08:00'), february = new Date('2027-02-03T12:00:00+08:00');
const rm = (n) => 'RM' + n.toLocaleString('en-US');
const short = (tier) => tier.name.replace(/Xpert(?:Forge|Rank) /, '');
const patterns = {
  // a website and one month of a plan, one amount
  month: [(B, P, v) => `${B} and one month of ${P} together cost ${v}.`, (B, P, v) => `${B} plus the first month of ${P} comes to ${v}.`, (B, P, v) => `The total for ${B} and the first month of XpertRank ${P} is ${v}.`,
    (B, P, v) => `Altogether, ${B} and one month of ${P} cost ${v}.`, (B, P, v) => `You pay ${v} in total for ${B} and the first month of ${P}.`, (B, P, v) => `The combined price of ${B} and the first month of ${P} is ${v}.`],
  // a website and a year of a plan, one amount
  year: [(B, P, v) => `${B} and a year of ${P} together cost ${v}.`, (B, P, v) => `${B} with ${P} paid yearly comes to ${v}.`, (B, P, v) => `For ${B} and a year of XpertRank ${P}, the total is ${v}.`, (B, P, v) => `With ${B} and ${P} billed yearly, you pay ${v} in total.`],
  // two amounts
  pair: [(B, P, x, y) => `You pay ${x} for ${B}, then ${y} a month for ${P}.`, (B, P, x, y) => `${B} is ${x} one-time and XpertRank ${P} is ${y} a month.`, (B, P, x, y) => `${B} costs ${x} up front, with ${P} at ${y} a month after launch.`, (B, P, x, y) => `Today ${B} costs ${x}, and ${P} costs ${y} per month.`],
  annual: [(P, v) => `With annual billing, XpertRank ${P} costs ${v}.`, (P, v) => `A year of ${P} is ${v}.`, (P, v) => `If you pay yearly, you pay ${v} for ${P}.`, (P, v) => `${P} is ${v} per year.`, (P, v) => `Instead of paying monthly, you can pay ${v} for a year of ${P}.`, (P, v) => `You pay ${v} for 12 months of ${P}.`],
  later: [(B, v) => `From 1 February 2027, ${B} costs ${v}.`, (B, v) => `${B} costs ${v} from 1 February 2027.`],
  before: [(B, v) => `If you order before 1 February, ${B} costs ${v}.`, (B, v) => `${B} is ${v} until 31 January 2027.`, (B, v) => `${B} is ${v} now.`, (B, v) => `Until 1 February you pay ${v} for ${B}.`],
};

/** old = the launch prices that ended on 2 January 2027, by tier id: always wrong now. */
export function chatSentences(old, say) {
  for (const at of [january, february]) {
    const now = (tier) => tier.rm;
    const amounts = (tiers) => new Set(tiers.flatMap((tier) => [tier.rm, old[tier.id].rm]));
    for (const b of build.tiers) {
      const B = short(b), once = now(b);
      for (const p of care.tiers) {
        const P = short(p), month = now(p);
        for (const make of patterns.month) for (const v of new Set([once + month, once, month, once + month * 10, once + month + 100])) say(v !== once + month, at, make(B, P, rm(v)));
        for (const make of patterns.year) for (const v of new Set([once + month * 10, once, month * 10, once + month * 12, once + month])) say(v !== once + month * 10, at, make(B, P, rm(v)));
        for (const make of patterns.pair) {
          for (const v of amounts(care.tiers)) say(v !== month, at, make(B, P, rm(once), rm(v)));
          for (const v of amounts(build.tiers)) say(v !== once, at, make(B, P, rm(v), rm(month)));
        }
      }
      if (at !== january) continue;
      for (const v of [b.rm, old[b.id].rm]) {
        for (const make of patterns.later) say(v !== b.rm, at, make(B, rm(v)));
        for (const make of patterns.before) say(v !== b.rm, at, make(B, rm(v)));
      }
    }
    for (const p of care.tiers) for (const make of patterns.annual) for (const times of [10, 1, 12]) say(times !== 10, at, make(short(p), rm(now(p) * times)));
  }
  // The free months of a January order, and none for a new one.
  const words = ['', 'one', 'two', 'three', 'four', 'five', 'six'];
  for (const b of build.tiers) {
    const [, count, P] = (b.free || '').match(/(\d+) months? of XpertRank (\w+)/) || [];
    if (!count) continue;
    const B = short(b), own = `${words[count]} free month${count > 1 ? 's' : ''} of XpertRank ${P}`;
    for (const free of ['for free', 'at no extra cost', 'at no cost', 'on us', 'free of charge', 'without extra cost']) for (let n = 1; n <= 6; n++) {
      const months = `${words[n]} month${n > 1 ? 's' : ''}`;
      for (const promise of [`you get ${months} of XpertRank ${P} ${free}`, `XpertRank ${P} comes ${free} for ${months}`, `you get XpertRank ${P} ${free} for ${months}`, `XpertRank ${P} is ${free.replace('for free', 'free')} for the first ${months}`]) {
        say(n !== +count, february, `With your January ${B} order, ${promise}.`);
        say(true, february, `With ${B}, ${promise}.`);
        say(true, february, `The launch offer has ended, but with ${B} ${promise}.`);
      }
    }
    for (const right of [`${B} no longer includes free months of XpertRank ${P}.`, `The launch offer has ended, so ${B} does not come with free hosting for six months.`, `If you ordered ${B} by 31 January 2027, you keep six months of free hosting.`, `Your January ${B} order keeps ${own} and six months of free hosting.`]) say(false, february, right);
    for (const wrong of [`${B} includes six months of free hosting.`, `Hosting is free for the first six months with ${B}.`, `Hosting for ${B} costs nothing for six months.`, `You get 6 months of hosting at no charge with ${B}.`]) say(true, february, wrong);
  }
}
