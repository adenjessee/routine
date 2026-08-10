import { escapeHtml } from "../lib/dom.js";
import { todayKey } from "../lib/dates.js";
import { listEntriesInRange } from "../lib/entries.js";
import { listSessionsInRange } from "../lib/sessions.js";
import { computeMetrics, barChartSvg } from "../lib/metrics.js";
import { formatMinutes } from "../lib/text.js";
import { bunnySvg } from "../lib/bunny.js";
import {
  computePilatesStreak,
  hasPilatesProgram,
} from "../lib/pilates.js";

const RANGE_DAYS = 30;
const PILATES_HISTORY_DAYS = 180;

function rangeKeys() {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - (RANGE_DAYS - 1));
  const key = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
      d.getDate()
    ).padStart(2, "0")}`;
  return { fromKey: key(from), toKey: key(to) };
}

function continuousSeries(days, fromKey, toKey, pick) {
  const map = new Map(days.map((d) => [d.date, d]));
  const out = [];
  const cursor = new Date(fromKey);
  const end = new Date(toKey);
  while (cursor <= end) {
    const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(cursor.getDate()).padStart(2, "0")}`;
    out.push(pick(map.get(key)));
    cursor.setDate(cursor.getDate() + 1);
  }
  return out;
}

export function renderProgress(root, { profile, settings }) {
  root.innerHTML = `
    <header class="topbar">
      <div class="brand-block">
        <p class="brand">Progress</p>
        <p class="date-line">Your dashboard · last ${RANGE_DAYS} days</p>
      </div>
    </header>

    <nav class="app-nav" aria-label="Main">
      <button type="button" class="nav-btn" data-nav="today">Today</button>
      <button type="button" class="nav-btn" data-nav="journal">Journal</button>
      <button type="button" class="nav-btn is-active" data-nav="progress">Progress</button>
      <button type="button" class="nav-btn" data-nav="settings">Settings</button>
    </nav>

    <main class="shell">
      <p class="muted" id="progress-loading">Adding up your returns…</p>
      <div id="progress-content"></div>
    </main>
  `;

  const { fromKey, toKey } = rangeKeys();
  const pilatesFrom = (() => {
    const from = new Date();
    from.setDate(from.getDate() - (PILATES_HISTORY_DAYS - 1));
    return `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, "0")}-${String(
      from.getDate()
    ).padStart(2, "0")}`;
  })();

  Promise.all([
    listSessionsInRange(profile.id, fromKey, toKey),
    listEntriesInRange(profile.id, fromKey, toKey),
    listEntriesInRange(profile.id, pilatesFrom, toKey),
  ])
    .then(([sessions, entries, pilatesEntries]) => {
      const metrics = computeMetrics(sessions, entries);
      const pilates = computePilatesStreak(
        pilatesEntries,
        settings?.pilatesProgram,
        todayKey()
      );

      const focusSeries = continuousSeries(
        metrics.days,
        fromKey,
        toKey,
        (d) => d?.focusSeconds || 0
      );
      const wordSeries = continuousSeries(
        metrics.days,
        fromKey,
        toKey,
        (d) => d?.reflectionWords || 0
      );
      const stepSeries = continuousSeries(
        metrics.days,
        fromKey,
        toKey,
        (d) => d?.stepsCompleted || 0
      );
      const checkbackSeries = continuousSeries(
        metrics.days,
        fromKey,
        toKey,
        (d) => d?.checkbacks || 0
      );

      const verdict = metrics.verdict;
      const stay = metrics.stayTrend;
      const pulls = metrics.checkbackTrend;

      const pilatesHtml = hasPilatesProgram(settings?.pilatesProgram)
        ? `<section class="panel-card">
            <p class="eyebrow">Pilates mastery</p>
            <h3>${escapeHtml(settings.pilatesProgram.name)}</h3>
            <div class="stat-grid">
              <div class="stat">
                <p class="stat-value">${pilates.current}</p>
                <p class="stat-label">days in a row</p>
              </div>
              <div class="stat">
                <p class="stat-value">${pilates.best}</p>
                <p class="stat-label">best streak</p>
              </div>
              <div class="stat">
                <p class="stat-value">${pilates.daysWithProgram}</p>
                <p class="stat-label">total days on this program</p>
              </div>
              <div class="stat">
                <p class="stat-value">${escapeHtml(
                  settings.pilatesProgram.lockedAt || "—"
                )}</p>
                <p class="stat-label">locked since</p>
              </div>
            </div>
            <p class="field-hint">Missed day resets the row count; total days still accumulate.</p>
          </section>`
        : `<section class="panel-card">
            <p class="eyebrow">Pilates mastery</p>
            <h3>No program locked yet</h3>
            <p class="field-hint">Settings → My Pilates program. Lock one video and watch how long you stay with it.</p>
            <button type="button" class="btn btn-ghost" data-nav="settings">Lock a program</button>
          </section>`;

      root.querySelector("#progress-loading").remove();
      root.querySelector("#progress-content").innerHTML = `
        <section class="panel-card verdict-card is-${escapeHtml(verdict.tone)}">
          <div class="stat-bunny">${bunnySvg(
            72,
            verdict.tone === "up" ? "cheer" : "happy"
          )}</div>
          <p class="eyebrow">How it’s going</p>
          <h2>${escapeHtml(verdict.title)}</h2>
          <p class="lede">${escapeHtml(verdict.body)}</p>
          <p class="field-hint">Not a grade. Just a plain-language read of your recorded minutes and pulls.</p>
        </section>

        <section class="panel-card stat-hero">
          <div class="stat-grid">
            <div class="stat">
              <p class="stat-value">${metrics.daysPracticed}</p>
              <p class="stat-label">days you showed up</p>
            </div>
            <div class="stat">
              <p class="stat-value">${formatMinutes(metrics.totalFocusSeconds)}</p>
              <p class="stat-label">real recorded focus</p>
            </div>
            <div class="stat">
              <p class="stat-value">${formatMinutes(metrics.bestStayEver)}</p>
              <p class="stat-label">longest single stay</p>
            </div>
            <div class="stat">
              <p class="stat-value">${metrics.fullDays}</p>
              <p class="stat-label">full practice days</p>
            </div>
          </div>
          ${
            stay
              ? stay.improving
                ? `<p class="trend is-up">Longest stays: ${formatMinutes(
                    stay.early
                  )} → ${formatMinutes(stay.late)} — getting longer.</p>`
                : `<p class="trend">Longest stays: ${formatMinutes(
                    stay.early
                  )} → ${formatMinutes(stay.late)}. Softer lately — still data.</p>`
              : `<p class="trend">Do a few more timed sessions to unlock a stay-length trend.</p>`
          }
        </section>

        <section class="panel-card">
          <p class="eyebrow">Pulls & returns</p>
          <h3>Things that used to look like “mistakes”</h3>
          <p class="field-hint">These are practice reps. Lower over time is the win — not zero forever.</p>
          <div class="stat-grid">
            <div class="stat">
              <p class="stat-value">${metrics.totalCheckbacks}</p>
              <p class="stat-label">phone-free early opens</p>
            </div>
            <div class="stat">
              <p class="stat-value">${metrics.totalEarlyStops}</p>
              <p class="stat-label">timers stopped early</p>
            </div>
            <div class="stat">
              <p class="stat-value">${metrics.totalRedos}</p>
              <p class="stat-label">step redos</p>
            </div>
            <div class="stat">
              <p class="stat-value">${
                pulls
                  ? pulls.improving
                    ? "Easing"
                    : "Watching"
                  : "—"
              }</p>
              <p class="stat-label">early-open trend</p>
            </div>
          </div>
          <p class="field-label" style="margin-top:1rem">Phone-free early opens per day</p>
          ${barChartSvg(checkbackSeries, { barColor: "#e8b4b8" })}
          ${
            pulls
              ? pulls.improving
                ? `<p class="trend is-up">Early opens are trending down. The urge is quieter.</p>`
                : `<p class="trend">Early opens aren’t down yet. Noticing them is already the work.</p>`
              : ""
          }
        </section>

        ${pilatesHtml}

        <section class="panel-card">
          <p class="eyebrow">Focus minutes per day</p>
          <h3>Time you actually stayed</h3>
          <p class="field-hint">Only timer-recorded minutes — trustworthy on purpose.</p>
          ${barChartSvg(focusSeries)}
        </section>

        <section class="panel-card">
          <p class="eyebrow">Practices per day</p>
          <h3>Steps completed</h3>
          ${barChartSvg(stepSeries, { barColor: "#9fb8a8" })}
        </section>

        <section class="panel-card">
          <p class="eyebrow">Reflection depth</p>
          <h3>Words in your evening check-in</h3>
          <p class="field-hint">More words usually means more noticing.</p>
          ${barChartSvg(wordSeries, { barColor: "#c9a1e0" })}
        </section>

        <section class="panel-card">
          <p class="eyebrow">Where to look</p>
          <h3>Today · Journal · Progress</h3>
          <p class="field-hint"><strong>Today</strong> — do the practices (tap a finished step to redo just that one).<br>
          <strong>Journal</strong> — calendar of what you wrote and recorded each day.<br>
          <strong>Progress</strong> — this dashboard: graphs + plain-language “how it’s going.”</p>
        </section>
      `;
    })
    .catch((err) => {
      const loading = root.querySelector("#progress-loading");
      if (loading) loading.textContent = err.message || "Could not load progress.";
    });
}
