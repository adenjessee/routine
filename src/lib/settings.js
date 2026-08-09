import { supabase } from "./supabase.js";

export const DEFAULT_SETTINGS = {
  soundOn: true,
  /** Extra timer durations in minutes, added to every timed step. */
  customDurations: [],
};

export function withDefaults(settings = {}) {
  return {
    ...DEFAULT_SETTINGS,
    ...settings,
    customDurations: Array.isArray(settings.customDurations)
      ? settings.customDurations.filter((n) => Number.isFinite(n) && n > 0 && n <= 240)
      : [],
  };
}

export async function saveSettings(userId, settings) {
  const { error } = await supabase
    .from("profiles")
    .update({ settings })
    .eq("id", userId);
  if (error) throw error;
  return settings;
}

/** Merge a step's presets with the user's custom durations (minutes). */
export function durationsForStep(step, settings) {
  const base = step.timerPresets || [];
  const merged = [...new Set([...base, ...settings.customDurations])];
  return merged.sort((a, b) => a - b);
}
