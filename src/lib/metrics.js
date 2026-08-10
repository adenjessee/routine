import { wordCount } from "./text.js";
import { EVENING_TEXT_FIELDS, STEPS } from "../data/routine.js";
import { redoCountForDay } from "./step-reset.js";

/**
 * Deterministic progress metrics. Answers: "am I staying a little longer?"
 * and "are the pulls getting quieter?" — never a pass/fail grade.
 */
export function computeMetrics(sessions, entries) {
  const byDay = new Map();

  for (const session of sessions) {
    const day = byDay.get(session.entry_date) || {
      focusSeconds: 0,
      bestSession: 0,
      sessions: 0,
      earlyStops: 0,
    };
    day.focusSeconds += session.actual_seconds;
    day.bestSession = Math.max(day.bestSession, session.actual_seconds);
    day.sessions += 1;
    if (!session.completed) day.earlyStops += 1;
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
    entryDays.set(entry.entry_date, {
      words,
      completed,
      checkbacks: Number(answers.phoneAwayCheckbacks || 0),
      redos: redoCountForDay(answers),
    });
  }

  const allDates = [...new Set([...byDay.keys(), ...entryDays.keys()])].sort();

  const days = allDates.map((date) => ({
    date,
    focusSeconds: byDay.get(date)?.focusSeconds || 0,
    bestSession: byDay.get(date)?.bestSession || 0,
    sessionCount: byDay.get(date)?.sessions || 0,
    earlyStops: byDay.get(date)?.earlyStops || 0,
    reflectionWords: entryDays.get(date)?.words || 0,
    stepsCompleted: entryDays.get(date)?.completed || 0,
    checkbacks: entryDays.get(date)?.checkbacks || 0,
    redos: entryDays.get(date)?.redos || 0,
  }));

  const totalFocusSeconds = days.reduce((sum, d) => sum + d.focusSeconds, 0);
  const bestStayEver = days.reduce((max, d) => Math.max(max, d.bestSession), 0);
  const daysPracticed = days.filter(
    (d) => d.focusSeconds > 0 || d.stepsCompleted > 0
  ).length;
  const fullDays = days.filter((d) => d.stepsCompleted >= STEPS.length).length;
  const totalCheckbacks = days.reduce((sum, d) => sum + d.checkbacks, 0);
  const totalRedos = days.reduce((sum, d) => sum + d.redos, 0);
  const totalEarlyStops = days.reduce((sum, d) => sum + d.earlyStops, 0);

  const stayTrend = halfTrend(days.filter((d) => d.bestSession > 0), "bestSession");
  const checkbackTrend = halfTrend(
    days.filter((d) => d.checkbacks > 0 || d.focusSeconds > 0),
    "checkbacks",
    { lowerIsBetter: true }
  );

  return {
    days,
    totalFocusSeconds,
    bestStayEver,
    daysPracticed,
    fullDays,
    totalCheckbacks,
    totalRedos,
    totalEarlyStops,
    stayTrend,
    checkbackTrend,
    verdict: buildVerdict({
      daysPracticed,
      stayTrend,
      checkbackTrend,
      fullDays,
    }),
  };
}

function halfTrend(active, field, { lowerIsBetter = false } = {}) {
  if (active.length < 4) return null;
  const mid = Math.floor(active.length / 2);
  const avg = (list) =>
    list.reduce((sum, d) => sum + (d[field] || 0), 0) / list.length;
  const early = avg(active.slice(0, mid));
  const late = avg(active.slice(mid));
  const improving = lowerIsBetter ? late < early : late > early;
  return { early, late, improving, lowerIsBetter };
}

function buildVerdict({ daysPracticed, stayTrend, checkbackTrend, fullDays }) {
  if (daysPracticed === 0) {
    return {
      tone: "neutral",
      title: "Ready when you are",
      body: "Your dashboard fills in as you practice. Nothing here grades you — it only shows what you recorded.",
    };
  }

  const wins = [];
  if (stayTrend?.improving) wins.push("longest stays are getting longer");
  if (checkbackTrend?.improving) wins.push("phone-free early opens are easing");
  if (fullDays >= 3) wins.push("several full practice days");

  if (wins.length >= 2) {
    return {
      tone: "up",
      title: "You’re building",
      body: `Good signs: ${wins.join("; ")}. Keep returning — that’s the skill.`,
    };
  }
  if (wins.length === 1) {
    return {
      tone: "up",
      title: "Something is working",
      body: `Nice: ${wins[0]}. One clear win is enough to keep going.`,
    };
  }
  if (stayTrend && !stayTrend.improving) {
    return {
      tone: "gentle",
      title: "A softer stretch",
      body: "Recent stays aren’t longer yet. That’s information, not failure. A return tomorrow still counts.",
    };
  }
  return {
    tone: "neutral",
    title: "Showing up",
    body: `${daysPracticed} day${daysPracticed === 1 ? "" : "s"} practiced. Keep collecting honest minutes — trends need a little time.`,
  };
}

/** Simple inline SVG bar chart. */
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
