const STORAGE_KEY = "learn-to-stay:v1";

function todayKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** @returns {import('./routine-data.js').DayState} */
export function createEmptyState() {
  return {
    date: todayKey(),
    started: false,
    completed: {},
    answers: {},
    activeIndex: 0,
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyState();
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.date !== todayKey()) {
      return createEmptyState();
    }
    return {
      ...createEmptyState(),
      ...parsed,
      completed: parsed.completed || {},
      answers: parsed.answers || {},
    };
  } catch {
    return createEmptyState();
  }
}

/** @param {ReturnType<typeof createEmptyState>} state */
export function saveState(state) {
  const payload = { ...state, date: todayKey() };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

export function clearToday() {
  localStorage.removeItem(STORAGE_KEY);
}

export function formatTodayLabel() {
  return new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}
