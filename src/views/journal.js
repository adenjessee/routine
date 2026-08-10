import { STEPS, EVENING_TEXT_FIELDS } from "../data/routine.js";
import {
  daysInMonth,
  formatShortDate,
  monthLabel,
  parseDateKey,
  startWeekday,
  todayKey,
} from "../lib/dates.js";
import { debounce, escapeHtml } from "../lib/dom.js";
import {
  completedCount,
  emptyEntry,
  getEntryForDate,
  listEntriesInRange,
  upsertEntry,
} from "../lib/entries.js";
import { listSessionsForDate, secondsForStep } from "../lib/sessions.js";
import { signPhotoUrls } from "../lib/photos.js";
import { formatMinutes } from "../lib/text.js";

function labelForChoice(step, value, otherValue) {
  if (!value) return "";
  if (value === "other") return otherValue || "Other";
  const opt = step.field?.options?.find((o) => o.id === value);
  return opt?.label || value;
}

function summarizeEntry(entry, sessions) {
  if (!entry && !sessions?.length) {
    return "<p class='muted'>No entry for this day yet.</p>";
  }
  const answers = entry?.answers || {};
  const completed = entry?.completed || {};
  const done = completedCount(completed);
  const bits = [];

  if (entry) {
    bits.push(`<p><strong>${done} / ${STEPS.length}</strong> practices completed</p>`);
  }

  for (const step of STEPS) {
    const stepSeconds = sessions ? secondsForStep(sessions, step.id) : 0;
    if (!completed[step.id] && !stepSeconds) continue;
    const timePart = stepSeconds
      ? ` <span class="muted">· ${formatMinutes(stepSeconds)} recorded</span>`
      : "";
    bits.push(
      `<p class="journal-step">${completed[step.id] ? "✓" : "◦"} ${escapeHtml(
        step.title
      )}${timePart}</p>`
    );

    if (step.field?.kind === "choice") {
      const text = labelForChoice(
        step,
        answers[step.field.key],
        answers[step.field.otherKey]
      );
      if (text) bits.push(`<p class="muted journal-indent">${escapeHtml(text)}</p>`);
    }
    if (step.id === "pilates" && answers.pilatesProgramName) {
      bits.push(
        `<p class="muted journal-indent">Program: ${escapeHtml(
          answers.pilatesProgramName
        )}</p>`
      );
    }
  }

  const checkbacks = Number(answers.phoneAwayCheckbacks || 0);
  if (checkbacks > 0 || completed["morning-phone"]) {
    bits.push(
      `<p class="muted journal-indent">Phone-free early opens noticed: ${checkbacks}</p>`
    );
  }

  for (const field of EVENING_TEXT_FIELDS) {
    const val = String(answers[field.key] || "").trim();
    if (val) {
      bits.push(
        `<div class="journal-qa is-${field.tone}"><p class="field-label">${escapeHtml(
          field.label
        )}</p><p>${escapeHtml(val)}</p></div>`
      );
    }
  }

  const looking = answers.lookingFor;
  if (Array.isArray(looking) && looking.length) {
    const evening = STEPS.find((s) => s.id === "evening");
    const labels = looking.map((id) => {
      if (id === "other") return answers.lookingForOther || "Something else";
      return evening?.field?.items?.find((item) => item.id === id)?.label || id;
    });
    bits.push(
      `<div class="journal-qa"><p class="field-label">When I switched, I was looking for…</p><p>${escapeHtml(
        labels.join(", ")
      )}</p></div>`
    );
  }

  return bits.join("") || "<p class='muted'>No entry for this day yet.</p>";
}

export function renderJournal(root, { profile, onBackToday }) {
  const now = new Date();
  let year = now.getFullYear();
  let month = now.getMonth();
  let selected = todayKey();
  /** @type {Map<string, any>} */
  let byDate = new Map();
  let selectedEntry = null;
  let selectedSessions = [];
  let loading = true;
  let status = "";

  const persistNotes = debounce(async () => {
    const notes = root.querySelector("#day-notes")?.value || "";
    const base = selectedEntry || emptyEntry(selected);
    const saved = await upsertEntry(profile.id, {
      ...base,
      entry_date: selected,
      journal_notes: notes,
      started: base.started || Boolean(notes.trim()),
    });
    selectedEntry = saved;
    byDate.set(selected, saved);
    status = "Saved";
    const hint = root.querySelector("#journal-sync");
    if (hint) hint.textContent = status;
    paintCalendarOnly();
  }, 400);

  async function loadSelectedDay() {
    selectedEntry =
      byDate.get(selected) || (await getEntryForDate(profile.id, selected));
    if (selectedEntry) byDate.set(selected, selectedEntry);
    selectedSessions = await listSessionsForDate(profile.id, selected);
  }

  async function loadMonth() {
    loading = true;
    status = "Loading…";
    paint();
    const from = `${year}-${String(month + 1).padStart(2, "0")}-01`;
    const last = daysInMonth(year, month);
    const to = `${year}-${String(month + 1).padStart(2, "0")}-${String(last).padStart(2, "0")}`;
    const rows = await listEntriesInRange(profile.id, from, to);
    byDate = new Map(rows.map((row) => [row.entry_date, row]));
    await loadSelectedDay();
    loading = false;
    status = "Private to you";
    paint();
  }

  function paintCalendarOnly() {
    const grid = root.querySelector("#cal-grid");
    if (!grid) return;
    grid.innerHTML = buildGrid();
    bindDayButtons();
  }

  function buildGrid() {
    const totalDays = daysInMonth(year, month);
    const offset = startWeekday(year, month);
    const cells = [];
    for (let i = 0; i < offset; i += 1) {
      cells.push(`<span class="cal-cell is-empty"></span>`);
    }
    for (let day = 1; day <= totalDays; day += 1) {
      const key = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const entry = byDate.get(key);
      const done = completedCount(entry?.completed || {});
      const has = Boolean(entry);
      const isSelected = key === selected;
      const isToday = key === todayKey();
      cells.push(`
        <button type="button" class="cal-cell ${has ? "has-entry" : ""} ${
          isSelected ? "is-selected" : ""
        } ${isToday ? "is-today" : ""}" data-date="${key}" aria-label="${key}${
          has ? `, ${done} of ${STEPS.length} done` : ""
        }">
          <span class="cal-day">${day}</span>
          ${has ? `<span class="cal-dot" aria-hidden="true"></span>` : ""}
          ${has ? `<span class="cal-mini">${done}/${STEPS.length}</span>` : ""}
        </button>
      `);
    }
    return cells.join("");
  }

  function bindDayButtons() {
    root.querySelectorAll("[data-date]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        selected = btn.getAttribute("data-date");
        await loadSelectedDay();
        paint();
      });
    });
  }

  async function paintPhotos() {
    const wrap = root.querySelector("#day-photos");
    if (!wrap) return;
    const photos = selectedEntry?.photos || [];
    if (!photos.length) {
      wrap.innerHTML = "";
      return;
    }
    try {
      const signed = await signPhotoUrls(photos);
      wrap.innerHTML = `
        <p class="field-label">Photos from this day</p>
        <div class="photo-thumbs">
          ${signed
            .filter((p) => p.url)
            .map(
              (p) =>
                `<a href="${p.url}" target="_blank" rel="noopener"><img class="photo-thumb" src="${p.url}" alt="Photo from this day" loading="lazy" /></a>`
            )
            .join("")}
        </div>`;
    } catch {
      wrap.innerHTML = "<p class='muted'>Photos could not load.</p>";
    }
  }

  function paint() {
    root.innerHTML = `
      <header class="topbar">
        <div class="brand-block">
          <p class="brand">Journal</p>
          <p class="date-line">One private entry per day</p>
        </div>
        <p class="sync-hint" id="journal-sync">${escapeHtml(status)}</p>
      </header>

      <nav class="app-nav" aria-label="Main">
        <button type="button" class="nav-btn" data-nav="today">Today</button>
        <button type="button" class="nav-btn is-active" data-nav="journal">Journal</button>
        <button type="button" class="nav-btn" data-nav="progress">Progress</button>
        <button type="button" class="nav-btn" data-nav="settings">Settings</button>
      </nav>

      <main class="shell">
        <section class="panel-card">
          <div class="cal-head">
            <button type="button" class="icon-btn" id="prev-month" aria-label="Previous month">‹</button>
            <h2>${monthLabel(year, month)}</h2>
            <button type="button" class="icon-btn" id="next-month" aria-label="Next month">›</button>
          </div>
          <div class="cal-weekdays" aria-hidden="true">
            <span>S</span><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span>
          </div>
          <div class="cal-grid" id="cal-grid">
            ${loading ? `<p class="muted">Loading calendar…</p>` : buildGrid()}
          </div>
        </section>

        <section class="panel-card day-card">
          <p class="eyebrow">Day entry</p>
          <h3>${formatShortDate(parseDateKey(selected))}</h3>
          <div class="day-summary">
            ${loading ? "<p class='muted'>Loading…</p>" : summarizeEntry(selectedEntry, selectedSessions)}
          </div>
          <div id="day-photos"></div>
          <div class="field">
            <label for="day-notes">Extra notes for this day</label>
            <p class="field-hint">Add anything you want to remember. Saved to your private cloud journal.</p>
            <textarea id="day-notes" maxlength="2000" placeholder="Optional details…">${escapeHtml(
              selectedEntry?.journal_notes || ""
            )}</textarea>
          </div>
          <button type="button" class="btn btn-ghost" id="back-today">Back to today’s practice</button>
        </section>
      </main>
    `;

    root.querySelector("#prev-month")?.addEventListener("click", () => {
      month -= 1;
      if (month < 0) {
        month = 11;
        year -= 1;
      }
      loadMonth();
    });
    root.querySelector("#next-month")?.addEventListener("click", () => {
      month += 1;
      if (month > 11) {
        month = 0;
        year += 1;
      }
      loadMonth();
    });
    root.querySelector("#day-notes")?.addEventListener("input", () => {
      status = "Saving…";
      const hint = root.querySelector("#journal-sync");
      if (hint) hint.textContent = status;
      persistNotes();
    });
    root.querySelector("#back-today")?.addEventListener("click", () => onBackToday?.());
    if (!loading) {
      bindDayButtons();
      paintPhotos();
    }
  }

  loadMonth().catch((err) => {
    loading = false;
    status = err.message || "Could not load journal";
    paint();
  });
}
