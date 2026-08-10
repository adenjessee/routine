import { supabase } from "./supabase.js";

/**
 * Timer sessions are immutable rows: what actually happened, recorded once.
 * The running timer itself lives in localStorage so a reload or locked
 * screen never loses real elapsed time (it is wall-clock based).
 */

const ACTIVE_KEY = "learn-to-stay:active-timer";

export function loadActiveTimer() {
  try {
    const raw = localStorage.getItem(ACTIVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveActiveTimer(timer) {
  if (!timer) {
    localStorage.removeItem(ACTIVE_KEY);
    return;
  }
  localStorage.setItem(ACTIVE_KEY, JSON.stringify(timer));
}

export function startActiveTimer(stepId, plannedSeconds, extras = {}) {
  const timer = {
    stepId,
    plannedSeconds,
    startedAt: Date.now(),
    checkbacks: 0,
    lastCheckbackAt: null,
    ...extras,
  };
  saveActiveTimer(timer);
  return timer;
}

/**
 * Record that the user looked at the app during a phone-away timer.
 * Debounced: one checkback per 60s so a flurry of unlocks isn't inflated.
 */
export function registerCheckback(timer) {
  if (!timer) return timer;
  const now = Date.now();
  if (timer.lastCheckbackAt && now - timer.lastCheckbackAt < 60_000) {
    return timer;
  }
  const next = {
    ...timer,
    checkbacks: (timer.checkbacks || 0) + 1,
    lastCheckbackAt: now,
  };
  saveActiveTimer(next);
  return next;
}

export function elapsedSeconds(timer) {
  if (!timer) return 0;
  return Math.max(0, Math.floor((Date.now() - timer.startedAt) / 1000));
}

export function remainingSeconds(timer) {
  if (!timer) return 0;
  return Math.max(0, timer.plannedSeconds - elapsedSeconds(timer));
}

export async function recordSession(userId, entryDate, timer, completed) {
  const actual = Math.min(elapsedSeconds(timer), timer.plannedSeconds);
  const { data, error } = await supabase
    .from("timer_sessions")
    .insert({
      user_id: userId,
      entry_date: entryDate,
      step_id: timer.stepId,
      planned_seconds: timer.plannedSeconds,
      actual_seconds: actual,
      completed,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function listSessionsForDate(userId, entryDate) {
  const { data, error } = await supabase
    .from("timer_sessions")
    .select("id, step_id, planned_seconds, actual_seconds, completed, created_at")
    .eq("user_id", userId)
    .eq("entry_date", entryDate)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function listSessionsInRange(userId, fromDate, toDate) {
  const { data, error } = await supabase
    .from("timer_sessions")
    .select("entry_date, step_id, planned_seconds, actual_seconds, completed")
    .eq("user_id", userId)
    .gte("entry_date", fromDate)
    .lte("entry_date", toDate)
    .order("entry_date", { ascending: true });
  if (error) throw error;
  return data || [];
}

export function secondsForStep(sessions, stepId) {
  return sessions
    .filter((s) => s.step_id === stepId)
    .reduce((sum, s) => sum + s.actual_seconds, 0);
}
