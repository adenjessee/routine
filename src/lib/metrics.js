import { wordCount } from "./text.js";
import { EVENING_TEXT_FIELDS } from "../data/routine.js";
import { STEPS } from "../data/routine.js";

/**
 * Deterministic progress metrics computed from immutable timer sessions and
 * daily entries. Everything here answers one question: "am I staying a
 * little longer than I used to?"
 */
export function computeMetrics(sessions, entries) {
  const byDay = new Map();

  for (const session of sessions) {
    const day = byDay.get(session.entry_date) || {
      focusSeconds: 0,
      bestSession: 0,
      sessions: 0,
    };
    day.focusSeconds += session.actual_seconds;
    day.bestSession = Math.max(day.bestSession, session.actual_seconds);
    day.sessions += 1;
    byDay.set(session.entry_date, day);
  }

  const entryDays = new Map();
  for (const entry of entries) {
    const answers = entry.answers || {};
    const words = EVENING_TEXT_FIELDS.reduce(
      (sum, field) => sum + wordCount(answers[field.key]),
      0
    );
    const completed = Object.values(entry.completed || {}).filter(Boolean).length;
    entryDays.set(entry.entry_date, { words, completed });
  }

  const allDates = [...new Set([...byDay.keys(), ...entryDays.keys()])].sort();

  const days = allDates.map((date) => ({
    date,
    focusSeconds: byDay.get(date)?.focusSeconds || 0,
    bestSession: byDay.get(date)?.bestSession || 0,
    sessionCount: byDay.get(date)?.sessions || 0,
    reflectionWords: entryDays.get(date)?.words || 0,
    stepsCompleted: entryDays.get(date)?.completed || 0,
  }));

  const totalFocusSeconds = days.reduce((sum, d) => sum + d.focusSeconds, 0);
  const bestStayEver = days.reduce((max, d) => Math.max(max, d.bestSession), 0);
  const daysPracticed = days.filter(
    (d) => d.focusSeconds > 0 || d.stepsCompleted > 0
  ).length;
  const fullDays = days.filter((d) => d.stepsCompleted >= STEPS.length).length;

  // Trend: average best-session length, first half vs second half of range.
  const active = days.filter((d) => d.bestSession > 0);
  let stayTrend = null;
  if (active.length >= 4) {
    const mid = Math.floor(active.length / 2);
    const avg = (list) =>
      list.reduce((sum, d) => sum + d.bestSession, 0) / list.length;
    const early = avg(active.slice(0, mid));
    const late = avg(active.slice(mid));
    stayTrend = { early, late, improving: late > early };
  }

  return {
    days,
    totalFocusSeconds,
    bestStayEver,
    daysPracticed,
    fullDays,
    stayTrend,
  };
}

/** Simple inline SVG bar chart. values: number[], labels optional. */
export function barChartSvg(values, { height = 72, barColor = "#d88993" } = {}) {
  if (!values.length) return "";
  const max = Math.max(...values, 1);
  const barWidth = 100 / values.length;
  const bars = values
    .map((value, i) => {
      const h = Math.max(2, (value / max) * (height - 8));
      const x = i * barWidth + barWidth * 0.15;
      const w = barWidth * 0.7;
      const y = height - h;
      return `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${w.toFixed(
        2
      )}" height="${h.toFixed(2)}" rx="1.5" fill="${
        value > 0 ? barColor : "rgba(58,47,50,0.10)"
      }"/>`;
    })
    .join("");
  return `<svg viewBox="0 0 100 ${height}" preserveAspectRatio="none" class="bar-chart" role="img">${bars}</svg>`;
}
