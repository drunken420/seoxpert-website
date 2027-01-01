// Headings and cards: a hyphenated word such as "sold-out" or "one-time" never breaks at its hyphen (2026-12-31).
// Takes HTML or plain text without & or <, returns HTML for set:html. Tags, attributes and the words themselves stay as they are.
export const nb = (html: string) => html.replace(/<[^>]*>|\w+(?:-\w+)+/g, (m) => (m[0] === '<' ? m : `<span class="nb">${m}</span>`));
