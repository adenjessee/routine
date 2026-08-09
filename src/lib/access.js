import { supabase } from "./supabase.js";

/** Where access requests are emailed. */
export const OWNER_EMAIL = "adencjessee@gmail.com";

/**
 * Save the request in the database (never lost), then attempt to email the
 * owner via FormSubmit. The email is best-effort; the DB row is the record.
 */
export async function submitAccessRequest({ name, contact, reason }) {
  const { error } = await supabase
    .from("access_requests")
    .insert({ name, contact, reason });
  if (error) throw error;

  let emailed = false;
  try {
    const res = await fetch(`https://formsubmit.co/ajax/${OWNER_EMAIL}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        _subject: "Learn to Stay — new access request",
        name,
        contact,
        reason,
      }),
    });
    emailed = res.ok;
  } catch {
    emailed = false;
  }
  return { emailed };
}
