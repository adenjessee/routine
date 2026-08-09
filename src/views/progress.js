import { escapeHtml } from "../lib/dom.js";
import { todayKey } from "../lib/dates.js";
import { listEntriesInRange } from "../lib/entries.js";
import { listSessionsInRange } from "../lib/sessions.js";
import { computeMetrics, barChartSvg } from "../lib/metrics.js";
import { formatMinutes } from "../lib/text.js";
import { bunnySvg } from "../lib/bunny.js";

const RANGE_DAYS = 30;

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

/** Fill a continuous day series so charts show gaps honestly. */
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

export function renderProgress(root, { profile }) {
  root.innerHTML = `
    <header class="topbar">
      <div class="brand-block">
        <p class="brand">Progress</p>
        <p class="date-line">Last ${RANGE_DAYS} days · honest numbers only</p>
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

  Promise.all([
    listSessionsInRange(profile.id, fromKey, toKey),
    listEntriesInRange(profile.id, fromKey, toKey),
  ])
    .then(([sessions, entries]) => {
      const metrics = computeMetrics(sessions, entries);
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

      const trend = metrics.stayTrend;
      const trendHtml = trend
        ? trend.improving
          ? `<p class="trend is-up">Your longest stays are getting longer: about ${formatMinutes(
              trend.early
            )} early in this period, ${formatMinutes(trend.late)} recently. That is the skill growing.</p>`
          : `<p class="trend">Recent stays are a bit shorter than earlier ones (${formatMinutes(
              trend.late
            )} vs ${formatMinutes(
              trend.early
            )}). Not a failure — just information. Tomorrow is one more return.</p>`
        : `<p class="trend">Once you have a few more timed sessions, a trend appears here.</p>`;

      root.querySelector("#progress-loading").remove();
      root.querySelector("#progress-content").innerHTML = `
        <section class="panel-card stat-hero">
          <div class="stat-bunny">${bunnySvg(72, metrics.daysPracticed ? "cheer" : "happy")}</div>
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
          ${trendHtml}
        </section>

        <section class="panel-card">
          <p class="eyebrow">Focus minutes per day</p>
          <h3>Time you actually stayed</h3>
          <p class="field-hint">Only timer-recorded minutes count here — that’s what makes it trustworthy.</p>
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
          <p class="field-hint">More words usually means more noticing. Watch this grow as the questions get easier to answer.</p>
          ${barChartSvg(wordSeries, { barColor: "#c9a1e0" })}
        </section>

        <section class="panel-card">
          <p class="eyebrow">The only rule</p>
          <h3>Returns, not streaks</h3>
          <p class="field-hint">Missed days don’t erase anything here. The chart keeps every minute you ever recorded. If you drift — you return. That’s the whole practice.</p>
        </section>
      `;
    })
    .catch((err) => {
      const loading = root.querySelector("#progress-loading");
      if (loading) loading.textContent = err.message || "Could not load progress.";
    });
}
