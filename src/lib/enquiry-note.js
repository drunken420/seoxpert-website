// One small note per enquiry (2027-01-02, W-469), so our dashboard's Tasks list can show it until somebody ticks it.
// It only says when it came, from the form or the chat, and the form's fixed choice. Who wrote and what they wrote stay in the email.
// Without the ENQUIRY_KV setting (previews, local copies) nothing is written.
const KEEP = 150 * 86400; // seconds: the note ends by itself 150 days after the enquiry

/** After our own email went out: one try. Whatever goes wrong here, the visitor and the email notice nothing. */
export async function enquiryNote({ request, env }, from, need) {
  try {
    if (!env.ENQUIRY_KV || new URL(request.url).hostname !== 'seoxpert.my') return;
    const at = Date.now();
    // Stores list their keys in alphabetical order: counting down puts the newest first.
    const key = `enquiry:${9999999999999 - at}-${crypto.randomUUID().slice(0, 8)}`;
    const metadata = from === 'form' ? { at, from, need } : { at, from };
    // A fixed end moment, not "150 days from this write": the dashboard writes the same note again when it is ticked.
    await env.ENQUIRY_KV.put(key, '', { expiration: Math.floor(at / 1000) + KEEP, metadata });
  } catch { /* the email is what counts */ }
}
