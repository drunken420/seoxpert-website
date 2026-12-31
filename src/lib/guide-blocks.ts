// DRAFT, not live (guide looks, 28 Dec 2026). A small transform at build time: it reads the HTML of one guide part (from src/data/blog.ts)
// and gives it back with richer forms, so the looks can show a table as cards, a list of bold points as tiles, steps as numbered tiles and
// "avoid / write instead" tables as pairs. EVERY word, link and condition stays, as real text. Anything it does not know passes through untouched.
import type { Post } from '../data/blog';

export type Item = { b: string; rest: string };
/** A run of rows in a long table that belong together. `w` + `n`: a small word and a large figure ("Rule" + "5"); `t`: a short topic name. */
export type Group = { rows: number; w?: string; n?: string; t?: string };
export type Block =
  | { t: 'p'; html: string; lead?: boolean }
  | { t: 'key'; b: string; rest: string }
  | { t: 'h3'; html: string }
  | { t: 'list'; ordered: boolean; items: string[] }
  | { t: 'check'; items: string[] }
  | { t: 'points'; ordered: boolean; title: boolean; items: Item[] }
  | { t: 'tip'; label: string; html: string; example: boolean }
  | { t: 'tri'; label: string; head: string[]; rows: string[][]; form: 1 | 2; groups?: Group[]; named?: boolean }
  | { t: 'pair'; label: string; head: string[]; rows: string[][] }
  | { t: 'raw'; html: string };

const VOID = new Set(['br', 'img', 'input', 'hr', 'source', 'meta', 'link', 'col', 'wbr']);

/** Cut a string of HTML into its top-level elements. Loose text between them is kept as its own piece. */
export function splitTop(html: string): string[] {
  const out: string[] = [];
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^>]*?(\/?)>/g;
  let depth = 0, start = -1, last = 0, m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const name = m[2].toLowerCase();
    if (VOID.has(name) || m[3]) continue;
    if (!m[1]) {
      if (depth === 0) { const loose = html.slice(last, m.index); if (loose.trim()) out.push(loose.trim()); start = m.index; }
      depth++;
    } else if (depth > 0) {
      depth--;
      if (depth === 0) { out.push(html.slice(start, re.lastIndex)); last = re.lastIndex; }
    }
  }
  const tail = html.slice(last); if (tail.trim()) out.push(tail.trim());
  return out;
}
const inner = (el: string) => el.replace(/^<[^>]+>/, '').replace(/<\/[^>]+>\s*$/, '').trim();
const tagOf = (el: string) => (/^<([a-zA-Z0-9]+)/.exec(el)?.[1] || '').toLowerCase();
const classOf = (el: string) => /^<[^>]*\bclass="([^"]*)"/.exec(el)?.[1] || '';
const bold = (s: string): Item | null => { const m = /^<b>([\s\S]*?)<\/b>\s*([\s\S]*)$/.exec(s.trim()); return m && m[2].trim() ? { b: m[1], rest: m[2].trim() } : null; };

/** A long table whose row names all open with a number ("Rule 5(1)", "Rule 5(2)(c)", "Rule 6(1)") groups itself by that number: Rule 5, Rule 6. */
function autoGroups(head: string[], rows: string[][]): Group[] | undefined {
  if (rows.length < FOLD) return;
  const out: Group[] = [];
  for (const r of rows) {
    const m = /^([A-Za-z]+ )?(\d+)\b/.exec(textOf(r[0])); if (!m) return;
    const last = out[out.length - 1];
    if (last && last.n === m[2]) last.rows++; else out.push({ rows: 1, w: (m[1] || textOf(head[0])).trim(), n: m[2] });
  }
  return out.length > 1 && out.length < 7 && out.some((g) => g.rows > 1) ? out : undefined;
}
/** A table with this many rows or more folds on a phone: the first rows show, the rest opens with one tap. */
const FOLD = 8;

/** One guide part as a list of blocks. `state.tables` counts the three-column tables of the whole guide, so two in a row never look the same.
    `groups` (optional, from src/data/guide-looks.ts) names the topics of the part's long table; it is used only if it covers every row. */
export function toBlocks(html: string, state: { tables: number }, groups?: Group[]): Block[] {
  const blocks: Block[] = [];
  for (const el of splitTop(html)) {
    const tag = tagOf(el), cls = classOf(el), body = inner(el);
    if (tag === 'p' && !cls) {
      const k = bold(body);
      // a paragraph that opens with a bold sentence is a key point; one that opens with a bold word or two is still a paragraph
      if (k && /[.!?]$/.test(k.b.trim()) && k.b.length > 14) blocks.push({ t: 'key', ...k }); else blocks.push({ t: 'p', html: body });
    } else if (tag === 'h3' && !cls) blocks.push({ t: 'h3', html: body });
    else if ((tag === 'ul' || tag === 'ol') && (!cls || cls === 'bcheck')) {
      const items = splitTop(body).filter((x) => tagOf(x) === 'li').map(inner);
      const pts = items.map(bold);
      if (cls === 'bcheck') blocks.push({ t: 'check', items });
      else if (items.length > 1 && pts.every(Boolean)) blocks.push({ t: 'points', ordered: tag === 'ol', title: pts.every((x) => /[.!?]$/.test(x!.b.trim())), items: pts as Item[] });
      else blocks.push({ t: 'list', ordered: tag === 'ol', items });
    } else if (tag === 'div' && cls === 'btip') {
      const m = /^<b>([\s\S]*?)<\/b>([\s\S]*)$/.exec(body);
      if (m) blocks.push({ t: 'tip', label: m[1], html: m[2].trim(), example: /^example/i.test(m[1]) }); else blocks.push({ t: 'raw', html: el });
    } else if (tag === 'div' && /\bbtable\b/.test(cls)) {
      const head = [...(/<thead>([\s\S]*?)<\/thead>/.exec(el)?.[1] || '').matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((x) => x[1].trim());
      const rows = [...(/<tbody>([\s\S]*?)<\/tbody>/.exec(el)?.[1] || '').matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((r) => [...r[1].matchAll(/<(th|td)[^>]*>([\s\S]*?)<\/\1>/g)].map((c) => c[2].trim()));
      const label = /aria-label="([^"]*)"/.exec(el)?.[1] || '';
      if (head.length === 3 && rows.length && rows.every((r) => r.length === 3)) {
        if (/^avoid\b/i.test(head[0])) blocks.push({ t: 'pair', label, head, rows });
        else {
          const own = groups && groups.reduce((n, g) => n + g.rows, 0) === rows.length ? groups : undefined; groups = undefined;
          blocks.push({ t: 'tri', label, head, rows, form: (state.tables++ % 2 ? 2 : 1) as 1 | 2, groups: own || autoGroups(head, rows), named: !!own });
        }
      } else blocks.push({ t: 'raw', html: el });
    } else blocks.push({ t: 'raw', html: el });
  }
  const first = blocks[0]; if (first && first.t === 'p') first.lead = true;
  return blocks;
}

const prose = (b: Block) => b.t === 'p' || b.t === 'h3' || b.t === 'list';
const esc = (s: string) => s.replace(/&(?!#?\w+;)/g, '&amp;').replace(/"/g, '&quot;');
// a cell that holds nothing but a price ("RM99", "RM990 to RM5,990") is marked g-pr: the price is what the reader looks for, so the looks set it large
const priceOnly = (t: string) => /^(from )?RM ?[\d,.]+( (to|and) RM ?[\d,.]+)?( a (month|year))?$/i.test(textOf(t));
const cell = (c: string, label: string, text: string) => `<div class="${c}${priceOnly(text) ? ' g-pr' : ''}" role="cell"><span class="g-l" aria-hidden="true">${label}</span><div>${text}</div></div>`;

// Folding (phones only): a real <details>, open in the HTML, so every row is in the page as text. The small script closes it on a phone;
// on a computer its button is hidden and everything shows. Only whole rows are folded, never a tip, a key point or half a sentence.
const more = (n: number, html: string) => `<details class="g-more" open><summary class="g-ms"><span>Show ${n} more</span></summary>${html}<button type="button" class="g-ms g-less"><span>Show fewer</span></button></details>`;
// Cards that stand side by side must end level. Each card of a group gets a width in sixths of the row (2, 3, 4 or 6), chosen here from the
// length of its text, so the cards of one row need about the same height and no card is left half empty; a lone last card takes the full row.
// Two answers per card: --s3 for a look that puts up to three in a row, --s2 for up to two (narrow columns, tablets). Phones ignore both.
const PATS = [[6], [3, 3], [4, 2], [2, 4], [2, 2, 2]];
function spans(len: number[], max: 2 | 3): number[] {
  const cpl = (w: number) => (w === 6 ? (max === 3 ? 92 : 100) : (max === 3 ? 25.5 : 19) * w - 8); // letters per line in a card w sixths wide
  const n = len.length, best: { c: number; p: number[][] }[] = [{ c: 0, p: [] }];
  for (let i = 1; i <= n; i++) {
    let b = { c: Infinity, p: [] as number[][] };
    for (const pat of max === 3 ? PATS : PATS.slice(0, 4)) {
      const k = pat.length; if (k > i) continue;
      const lines = pat.map((w, j) => Math.ceil(len[i - k + j] / cpl(w))), top = Math.max(...lines);
      let c = best[i - k].c + lines.reduce((a, l, j) => a + (top - l) * pat[j], 0); // empty lines, weighed by width
      if (k === 1) c += n === 1 ? 0 : i === n ? 3 : 8; else if (pat[0] !== pat[1]) c += 1.5; // even rows first; a full row best at the end
      if (c < b.c) b = { c, p: [...best[i - k].p, pat] };
    }
    best[i] = b;
  }
  return best[n].p.flat();
}
/** The width marks of one group, as attributes for each card: style="--s3:2;--s2:3", plus class a6 or b6 where a card takes a full row. */
const fit = (len: number[]) => { const a = spans(len, 3), b = spans(len, 2); return len.map((_, i) => ({ style: `--s3:${a[i]};--s2:${b[i]}`, cls: `${a[i] === 6 ? ' a6' : ''}${b[i] === 6 ? ' b6' : ''}` })); };
type Row = { len: number; html: (f: { style: string; cls: string }) => string };
const set = (rows: Row[]) => { if (!rows.length) return ''; const f = fit(rows.map((r) => r.len)); return `<div class="g-set" role="rowgroup">${rows.map((r, i) => r.html(f[i])).join('')}</div>`; };

/** The blocks as HTML. The three looks style the same marks in three different ways (src/styles/look-*.css). */
export function renderBlocks(blocks: Block[]): string {
  let out = '', run = false;
  // a run of plain text: a short one (up to about two lines across the page) is marked "one", so a look can leave it in one column
  const size = (from: number) => { let n = 0; for (let i = from; i < blocks.length && prose(blocks[i]); i++) { const b = blocks[i]; if (b.t === 'p' && b.lead) continue; n += textOf(b.t === 'list' ? b.items.join(' ') : (b as { html: string }).html).length + (b.t === 'list' ? 400 : 0); } return n; };
  const open = (i: number) => { if (!run) { out += `<div class="g-run${size(i) < 290 ? ' one' : ''}">`; run = true; } };
  const close = () => { if (run) { out += '</div>'; run = false; } };
  for (const [i, b] of blocks.entries()) {
    if (prose(b)) open(i); else close();
    switch (b.t) {
      case 'p': out += `<p${b.lead ? ' class="g-lead"' : ''}>${b.html}</p>`; break;
      case 'h3': out += `<h3>${b.html}</h3>`; break;
      case 'list': { const t = b.ordered ? 'ol' : 'ul'; out += `<${t} class="g-list">${b.items.map((i) => `<li>${i}</li>`).join('')}</${t}>`; break; }
      case 'key': out += `<aside class="g-key"><i class="g-kp" aria-hidden="true"></i><p><b>${b.b}</b> <span>${b.rest}</span></p></aside>`; break;
      case 'check': out += `<ul class="g-check${b.items.length > 5 ? ' many' : ''}">${b.items.map((i) => `<li>${i}</li>`).join('')}</ul>`; break;
      case 'points': {
        const t = b.ordered ? 'ol' : 'ul';
        const f = fit(b.items.map((i) => textOf(i.rest).length + (b.title ? 0 : textOf(i.b).length)));
        const li = (k: number) => `<li${f[k].cls ? ` class="${f[k].cls.trim()}"` : ''} style="${f[k].style}">`;
        out += `<${t} class="g-points${b.ordered ? ' steps' : ''}${b.title ? ' titled' : ''} n${Math.min(b.items.length, 6)}">${b.items.map((i, k) => (b.title ? `${li(k)}<b class="g-pt">${i.b}</b><span>${i.rest}</span></li>` : `${li(k)}<span><b>${i.b}</b> ${i.rest}</span></li>`)).join('')}</${t}>`;
        break;
      }
      case 'tip': out += `<div class="g-tip${b.example ? ' ex' : ''}"><b class="g-tl">${b.label}</b><div class="g-tb">${b.html}</div></div>`; break;
      case 'tri': {
        const rows: Row[] = b.rows.map((r) => ({ len: textOf(r[1]).length + textOf(r[2]).length + 60, html: (f) => `<div class="g-row${f.cls}" role="row" style="${f.style}"><div class="g-k" role="rowheader">${r[0]}</div>${cell('g-a', b.head[1], r[1])}${cell('g-b', b.head[2], r[2])}</div>` }));
        let body = '';
        if (b.groups) {
          let at = 0; const parts: string[] = [];
          for (const g of b.groups) {
            const mine = rows.slice(at, at + g.rows); at += g.rows;
            const gh = `<div class="g-gh">${g.w ? `<span class="g-gw">${g.w}</span>` : ''}${g.n ? `<b class="g-gn">${g.n}</b>` : ''}${g.t ? `<span class="g-gt">${g.t}</span>` : ''}</div>`;
            // named topics fold one by one: the first two rows of a topic show
            parts.push(`<div class="g-grp">${gh}<div class="g-rows">${b.named && g.rows > 3 ? set(mine.slice(0, 2)) + more(g.rows - 2, set(mine.slice(2))) : set(mine)}</div></div>`);
          }
          if (b.named) body = parts.join('');
          else { // groups by number fold once: whole groups show until four rows are in view
            let k = 0, seen = 0; while (k < parts.length && seen < 4) seen += b.groups[k++].rows;
            body = parts.slice(0, k).join('') + (k < parts.length ? more(b.rows.length - seen, parts.slice(k).join('')) : '');
          }
        } else body = rows.length >= FOLD ? set(rows.slice(0, 4)) + more(rows.length - 4, set(rows.slice(4))) : set(rows);
        // row names that all start "1.", "2." are steps: the looks keep them in reading order
        const seq = !b.groups && b.rows.every((r) => /^\s*(<[^>]+>)*\s*\d+\./.test(r[0]));
        // l3: the last column holds clearly more text than the middle one, so a look can give it the wider column
        const sum = (k: 1 | 2) => b.rows.reduce((n, r) => n + textOf(r[k]).length, 0), l3 = !b.groups && sum(2) >= 1.3 * sum(1);
        out += `<div class="g-tri f${b.form}${b.groups ? (b.named ? ' grp named' : ' grp') : ''}${seq ? ' seq' : ''}${l3 ? ' l3' : ''}" role="table" aria-label="${esc(b.label)}"><div class="g-th" role="row">${b.head.map((h) => `<span role="columnheader">${h}</span>`).join('')}</div>${body}</div>`;
        break;
      }
      case 'pair':
        out += `<div class="g-pair" role="table" aria-label="${esc(b.label)}"><div class="g-th" role="row">${b.head.map((h) => `<span role="columnheader">${h}</span>`).join('')}</div>${b.rows.map((r) => `<div class="g-row" role="row"><div class="g-no" role="rowheader"><span class="g-l" aria-hidden="true">${b.head[0]}</span><div>${r[0]}</div></div>${cell('g-why', b.head[1], r[1])}${cell('g-yes', b.head[2], r[2])}</div>`).join('')}</div>`;
        break;
      default: out += b.html;
    }
  }
  close();
  return out;
}

/** Every part of a guide, ready for a look: its id, heading, short name and richer HTML. */
export function guideParts(post: Post, name: (id: string) => string, groups: Record<string, Group[]> = {}) {
  const state = { tables: 0 };
  return post.sections.map((s, i) => ({ id: s.id, h: s.h, n: String(i + 1).padStart(2, '0'), name: name(s.id), html: renderBlocks(toBlocks(s.html, state, groups[s.id])) }));
}

/** The plain text of some HTML, for a safety count: the looks must not lose a word. */
export function textOf(html: string) { return html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim(); }
