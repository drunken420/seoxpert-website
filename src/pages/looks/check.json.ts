// DRAFT, not live (guide looks). A safety count made at build time: for every guide, the text of each part after the transform
// (src/lib/guide-blocks.ts) must be the same as before it, word for word. Left out of the count: the labels a look repeats inside table cells, the group names of a long table and the fold buttons.
import { posts } from '../../data/blog';
import { guideExtra } from '../../data/guide-looks';
import { toBlocks, renderBlocks, textOf } from '../../lib/guide-blocks';
const flat = (h: string) => textOf(h).replace(/\s+/g, '');
export function GET() {
  const out: Record<string, unknown>[] = []; const kinds: Record<string, number> = {}; const grouped: string[] = [], folds: string[] = [];
  for (const p of posts) {
    const state = { tables: 0 }; let bad = 0, raw = 0; const where: string[] = [];
    for (const s of p.sections) {
      const blocks = toBlocks(s.html, state, guideExtra[p.slug]?.groups?.[s.id]);
      for (const b of blocks) { kinds[b.t] = (kinds[b.t] || 0) + 1; if (b.t === 'raw') raw++; }
      const html = renderBlocks(blocks, true);
      if (/class="g-gh"/.test(html)) grouped.push(`${p.slug}#${s.id}`); if (/class="g-more"/.test(html)) folds.push(`${p.slug}#${s.id}`);
      const after = html.replace(/<span class="g-l" aria-hidden="true">[\s\S]*?<\/span>/g, '').replace(/<div class="g-gh">[\s\S]*?<\/div>/g, '').replace(/<summary class="g-ms">[\s\S]*?<\/summary>/g, '').replace(/<button type="button" class="g-ms g-less">[\s\S]*?<\/button>/g, '');
      if (flat(after) !== flat(s.html)) { bad++; where.push(s.id); }
    }
    out.push({ slug: p.slug, parts: p.sections.length, differs: bad, where, untouched: raw });
  }
  return new Response(JSON.stringify({ kinds, grouped, folds, guides: out }, null, 1), { headers: { 'content-type': 'application/json' } });
}
