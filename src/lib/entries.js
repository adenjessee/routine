import { supabase } from "./supabase.js";
import { todayKey } from "./dates.js";

export function emptyEntry(dateKey = todayKey()) {
  return {
    entry_date: dateKey,
    started: false,
    completed: {},
    answers: {},
    journal_notes: "",
    photos: [],
  };
}

export async function getProfile() {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!user) return null;

  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, display_name, settings")
    .eq("id", user.id)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function getEntryForDate(userId, dateKey) {
  const { data, error } = await supabase
    .from("daily_entries")
    .select("*")
    .eq("user_id", userId)
    .eq("entry_date", dateKey)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function upsertEntry(userId, entry) {
  const payload = {
    user_id: userId,
    entry_date: entry.entry_date,
    started: Boolean(entry.started),
    completed: entry.completed || {},
    answers: entry.answers || {},
    journal_notes: entry.journal_notes || "",
    photos: entry.photos || [],
  };

  const { data, error } = await supabase
    .from("daily_entries")
    .upsert(payload, { onConflict: "user_id,entry_date" })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function listEntriesInRange(userId, fromDate, toDate) {
  const { data, error } = await supabase
    .from("daily_entries")
    .select("id, entry_date, started, completed, answers, journal_notes, photos, updated_at")
    .eq("user_id", userId)
    .gte("entry_date", fromDate)
    .lte("entry_date", toDate)
    .order("entry_date", { ascending: true });

  if (error) throw error;
  return data || [];
}

export function completedCount(completed = {}) {
  return Object.values(completed).filter(Boolean).length;
}
