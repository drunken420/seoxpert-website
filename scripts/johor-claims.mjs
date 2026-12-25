// Build-time check only (2026-12-25): SEOXpert works online and is not based in Johor, so no text of ours may say or suggest
// that we have a place, a team or clients there. npm test (scripts/check-site.mjs) runs it on every built page, llms.txt and
// chat.json. Its test sentences live in check-site.mjs; add one there for every new kind of mistake.
//
// It reads one sentence at a time:
//   1. Take out plain denials ("not based in Johor", "have no Johor office") and what belongs to the reader ("your office").
//   2. What is left is a claim when it names Johor, speaks about us and has a word such as based, office, team or clients,
//      or when it says the same in another way (the SAID list).
// So a denial about something else hides nothing: "We are not cheap, but our office is in Johor Bahru" is caught.
// It is a word check, not a reader: when in doubt it says claim (write the sentence more plainly), and it cannot know every wording.
import { decodeHTML } from 'entities';

const JOHOR = 'johore?(?: bahru)?|jb';
const PLACE = 'based|located|situated|headquartered|local|base|offices?|studios?|branch(?:es)?|teams?|staff|designers?|clients?|customers?';
const rule = (words, flags = 'i') => new RegExp(words.replaceAll('JOHOR', `(?:${JOHOR})\\b`).replaceAll('PLACE', `(?:${PLACE})\\b`), flags);
// The only words that may stand between "not" and the office: "not have an office or a team in". Never "our" or "only".
const SMALL = '(?:(?:yet|currently|have|had|has|keep|run|work|be|claim to|from|a|an|any|our own|physical|real|in|at|near|or|and no|PLACE|JOHOR),? )*';
const DENIAL = rule(`(?:\\b(?:not|never|without|none of our PLACE (?:is|are))|n't|\\b(?:have|has|with|and|or) no) ${SMALL}(?:PLACE|(?:in|from) JOHOR)(?:,? ${SMALL}(?:JOHOR|there\\b|here\\b))?`, 'gi');
// No denial of Johor: "not based in Johor only", "no office in KL, but one in Johor".
const HALF_DENIAL = [/^ (?:only|alone)\b/i, /^ in [A-Z].*(?:\bbut\b|\bonly\b|:)/];
const NOT_OURS = /\byour (?:clients|customers|office|studio|branch|staff|team|(?:business|company|shop) is (?:based|located))\b|\b(?:reach|win|attract) (?:more |new )?customers\b|\b(?:our|this) guide\b/gi;
const QUESTION = /^(?:is seoxpert|does seoxpert|are we|do we|should (?:you|i))\b[^?]*\?$/i; // the answer is read on its own
const US = /\b(?:we|our|ours|us|seoxpert)\b/i;
const HERE = rule('\\b(?:JOHOR|there\\b|here\\b)'); // "not based in Johor, but we have a team there"
const PRESENCE = rule('\\b(?:PLACE|here in\\b|(?:visit|find|meet|see) us\\b)');
const SAID = [
  "\\b(?:we are|we're|seoxpert is) (?:(?!(?:not|no|for|with|who|that|than|but|online|to|if|when|about|on|by)\\b)[\\w'-]+ )*JOHOR", // a trusted web design company in Johor
  '\\bseoxpert,? (?:in )?JOHOR',
  '^as an? [^,]*\\bJOHOR[^,]*, we\\b', // As a web design agency in Johor, we
  '^(?:based|located) in JOHOR(?:,| and)',
  "\\bwe(?: have|'ve)? (?:\\w+ )?(?:built|designed|helped|worked)\\b.*\\bJOHOR", // built websites for businesses in Johor
  '\\bwe (?:work|operate|started) (?:from|in|out of) JOHOR',
  '\\bour (?:\\w+ )?(?:people|projects?|work|websites?) in JOHOR',
  '\\btrusted by .*\\bJOHOR',
].map((words) => rule(words));

/** The text of a page, one block (paragraph, heading, table cell) per line, so two table cells never join into one sentence. */
export const blocks = (html) => html.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '\n').replace(/\s+/g, ' ')
  .replace(/<\/?(?:a|abbr|b|br|code|em|i|mark|small|span|strong|sub|sup|time|u|wbr)\b[^>]*>/gi, ' ').replace(/<[^>]+>/g, '\n');

/** Every sentence that says or suggests that we are in Johor. */
export function johorClaims(text) {
  const plain = decodeHTML(String(text)).replace(/[‘’]/g, "'").replace(/https?:\/\/[^\s)]+/g, ' ').replace(/\bUS(?=\$| dollar)/g, ' ').replace(/[^\S\n]+/g, ' ');
  // A new sentence starts after . ! ? or ; but "No. 12" and "Do we have an office in Johor? Yes." stay together.
  return plain.split(/\n|; |(?<=[.!?]["”')]*) (?!\d|yes\b)/i).map((s) => s.trim()).filter((s) => {
    if (!rule('\\bJOHOR').test(s) || QUESTION.test(s)) return false;
    const left = s.replace(DENIAL, (no, at) => (HALF_DENIAL.some((x) => x.test(s.slice(at + no.length))) ? no : ' ')).replace(NOT_OURS, ' ').replace(/ +/g, ' ').trim();
    return SAID.some((x) => x.test(left)) || (HERE.test(left) && US.test(left) && PRESENCE.test(left));
  });
}
