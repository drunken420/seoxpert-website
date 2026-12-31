// Build-time check only (2026-12-25): SEOXpert works online and is not based in Johor, so no text of ours may say or suggest
// that we have a place, a team or clients there. npm test (scripts/check-site.mjs) runs it on every built page, llms.txt and
// chat.json. Its test sentences live in check-site.mjs; add one there for every new kind of mistake.
//
// The rule is short on purpose: a sentence or question that names Johor AND speaks about us (we, our, us, SEOXpert) is stopped,
// whatever it says, unless it stands word for word in APPROVED. No list of words ("office", "headquarters", "not based") can
// tell every claim from every denial, and there are only a few such sentences. A person reads each one before it is added.
// A claim without "we" or our name is stopped when it is on the SAID list; that part cannot know every wording.
import { decodeHTML } from 'entities';

const JOHOR = /\b(?:johore?|jb)\b/i;
const US = /\b(?:we|our|ours|us|seoxpert)\b/i;
// Sentences of ours that name Johor and are true. Add one only after reading it: it must not suggest a place, people or clients there.
const APPROVED = [
  /^SEOXpert works online and is not based in Johor\.$/,
  /^(?:We work|Our team works) online and (?:are|is) not based in Johor\.$/,
  /^We have no (?:office in Johor|Johor office)\.$/,
  /^Is SEOXpert (?:based|a website design company) in Johor Bahru\?$/,
  /^With SEOXpert, multi-page website design for a Johor Bahru business costs from RM[\d,]+, paid once\.$/,
  /^If many of your customers come over from Singapore, read our guide to website design in Johor Bahru\.$/,
  /^Johor Bahru \d{1,2} \w+ \d{4} By SEOXpert$/, // the line under the title: topic, date, author
];
const SAID = [
  /^(?:based|located|headquartered) in (?:johore?|jb)\b(?: bahru)?(?:,| and)/i,
  /\btrusted by .*\b(?:johore?|jb)\b/i,
  /^your (?:\w+ )*(?:company|agency|studio|designers?|developers?|team|partner) in (?:johore?|jb)\b/i, // Your trusted web design company in Johor
];

/** The text of a page, one block (paragraph, heading, table cell) per line, so two table cells never join into one sentence. */
export const blocks = (html) => html.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '\n').replace(/\s+/g, ' ')
  .replace(/<\/?(?:a|abbr|b|br|code|em|i|mark|small|span|strong|sub|sup|time|u|wbr)\b[^>]*>/gi, ' ').replace(/<[^>]+>/g, '\n');

/** Every sentence that says or may suggest that we are in Johor. */
export function johorClaims(text) {
  const plain = decodeHTML(String(text)).replace(/[‘’]/g, "'").replace(/https?:\/\/[^\s)]+/g, ' ').replace(/\bUS(?=\$| dollar)/g, ' ').replace(/[^\S\n]+/g, ' ').replace(/ (?=[.,!?;])/g, '');
  // A new sentence starts after . ! ? or ; but "No. 12" and "Do we have an office in Johor? Yes." stay together.
  return plain.split(/\n|; |(?<=[.!?]["”')]*) (?!\d|yes\b)/i).map((s) => s.trim())
    .filter((s) => JOHOR.test(s) && !APPROVED.some((x) => x.test(s)) && (US.test(s) || SAID.some((x) => x.test(s))));
}
