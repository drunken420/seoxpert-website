// Build-time check only (Suhen 2026-11-30: the editing dashboard for handed-over websites is not built, so never promise one).
// npm test (scripts/check-site.mjs) runs it on OUR OWN text: every built page, llms.txt, chat.json and a rendered order email.
// It is a word heuristic, so it is NEVER used on live chat answers: the chat relies on its rules (rules 3 and 16 in
// src/lib/chat-ai.js). Its test sentences live in check-site.mjs; only add a case the function really handles.
//
// A sentence is cut into parts at ; : "but" and "however". A part is a promise when it
//   - names an editing dashboard, a CMS / content management system or an admin panel, and no negation sits in the
//     4 words before that name or the 5 words after it ("We do not provide an editing dashboard, CMS or admin panel",
//     "A CMS isn't part of it" pass; "No coding skills are needed to use the CMS we include" is caught), or
//   - offers a login or a dashboard to edit YOUR website, text, photos or pages ("You can log in and edit your website
//     yourself"), with no negation anywhere in the part. Our XpertInsight / XpertForesight dashboards show reports and
//     account details, so they only count when a sentence offers to edit the website with them.
const TOOL = /editing\s+dashboard|\bcms\b|content\s+management\s+system|admin\s+(panel|area|dashboard)/i;
const LOGIN = /\blog\s?-?in\b/i;
const DASH = /\b(dashboard|panel|editor)\b/i;
const OWN = /\b(edit|edits|editing|change|update)\b[^.]{0,40}?\b(it\s+yourself|yourself|your\s+own|your\s+(website|site|content|text|photos?|pages?)|the\s+website)\b/i;
const NEG = /^(no|not|never|none|cannot|without)$|n't$|^instead$|^rather$/i;
const words = (s) => s.split(/\s+/).map((w) => w.replace(/[^\w']/g, '')).filter(Boolean);

export function editPromises(text) {
  const out = [];
  for (const s of String(text).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/)) {
    const hit = s.split(/[;:]|\bbut\b|\bhowever\b/i).some((p) => {
      const m = p.match(TOOL);
      if (m) {
        const near = [...words(p.slice(0, m.index)).slice(-4), ...words(p.slice(m.index + m[0].length)).slice(0, 5)];
        return !near.some((w) => NEG.test(w));
      }
      if ((LOGIN.test(p) || DASH.test(p)) && OWN.test(p)) return !words(p).some((w) => NEG.test(w));
      return false;
    });
    if (hit) out.push(s.trim());
  }
  return out;
}
