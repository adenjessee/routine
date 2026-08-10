/** Pilates program lock — same routine every day is the mastery practice. */

export const PILATES_RECOMMENDATION = {
  name: "Move with Nicole — 15 Min Express Mat Pilates",
  url: "https://www.youtube.com/watch?v=MaQ7LZcS2ig",
  why: "Calm instructor, clear cues, no equipment, low spectacle. Short enough to finish. Lock THIS exact video and repeat it for weeks — that is the mastery practice. Switch only when it feels easy and automatic, not when you’re bored.",
};

export function emptyPilatesProgram() {
  return { name: "", url: "", lockedAt: null };
}

export function normalizePilatesProgram(program) {
  const name = String(program?.name || "").trim();
  const url = String(program?.url || "").trim();
  return {
    name,
    url,
    lockedAt: program?.lockedAt || null,
  };
}

export function hasPilatesProgram(program) {
  const p = normalizePilatesProgram(program);
  return Boolean(p.name);
}

export function pilatesProgramKey(program) {
  const p = normalizePilatesProgram(program);
  if (!p.name) return "";
  return `${p.name.toLowerCase()}|${p.url.toLowerCase()}`;
}

/**
 * Consecutive days ending at `todayKey` where Pilates was completed using
 * the currently locked program. Missed days break the streak (honest).
 */
export function computePilatesStreak(entries, program, todayKey) {
  const key = pilatesProgramKey(program);
  if (!key) {
    return { current: 0, best: 0, daysWithProgram: 0 };
  }

  const byDate = new Map(
    (entries || []).map((entry) => [entry.entry_date, entry])
  );

  let current = 0;
  const cursor = new Date(`${todayKey}T12:00:00`);
  for (;;) {
    const y = cursor.getFullYear();
    const m = String(cursor.getMonth() + 1).padStart(2, "0");
    const d = String(cursor.getDate()).padStart(2, "0");
    const dateKey = `${y}-${m}-${d}`;
    const entry = byDate.get(dateKey);
    const used =
      entry?.completed?.pilates &&
      entry?.answers?.pilatesProgramKey === key;
    if (!used) break;
    current += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  // Best streak + total days with this exact program across history.
  const matchingDates = (entries || [])
    .filter(
      (entry) =>
        entry.completed?.pilates && entry.answers?.pilatesProgramKey === key
    )
    .map((entry) => entry.entry_date)
    .sort();

  let best = 0;
  let run = 0;
  let prev = null;
  for (const date of matchingDates) {
    if (prev) {
      const a = new Date(`${prev}T12:00:00`);
      const b = new Date(`${date}T12:00:00`);
      const gap = Math.round((b - a) / 86400000);
      run = gap === 1 ? run + 1 : 1;
    } else {
      run = 1;
    }
    best = Math.max(best, run);
    prev = date;
  }

  return {
    current,
    best: Math.max(best, current),
    daysWithProgram: matchingDates.length,
  };
}
