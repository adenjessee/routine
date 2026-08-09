import { STEPS, EVENING_TEXT_FIELDS } from "../data/routine.js";
import { debounce, escapeHtml } from "../lib/dom.js";
import { formatLongDate, todayKey } from "../lib/dates.js";
import { emptyEntry, upsertEntry, completedCount } from "../lib/entries.js";

export function renderRoutine(root, { profile, entry, onEntryChange, onOpenJournal }) {
  let state = {
    ...emptyEntry(entry?.entry_date || todayKey()),
    ...entry,
    completed: { ...(entry?.completed || {}) },
    answers: { ...(entry?.answers || {}) },
  };

  let timerHandle = null;
  let saveError = "";

  const persist = debounce(async () => {
    try {
      const saved = await upsertEntry(profile.id, state);
      state = { ...state, ...saved, completed: saved.completed || {}, answers: saved.answers || {} };
      saveError = "";
      onEntryChange?.(state);
      updateSyncHint("Saved");
    } catch (err) {
      saveError = err.message || "Could not save";
      updateSyncHint(saveError, true);
    }
  }, 350);

  function updateProgress() {
    const done = completedCount(state.completed);
    const total = STEPS.length;
    const fill = root.querySelector("#progress-fill");
    const label = root.querySelector("#progress-label");
    if (fill) fill.style.width = `${Math.round((done / total) * 100)}%`;
    if (label) label.textContent = `${done} / ${total}`;
  }

  function updateSyncHint(text, isError = false) {
    const hint = root.querySelector("#sync-hint");
    if (!hint) return;
    hint.textContent = text;
    hint.classList.toggle("is-error", isError);
  }

  function getAnswer(key, fallback = "") {
    return state.answers[key] ?? fallback;
  }

  function setAnswer(key, value) {
    state.answers = { ...state.answers, [key]: value };
    persist();
    refreshCompleteButton();
  }

  function firstIncompleteIndex() {
    const idx = STEPS.findIndex((step) => !state.completed[step.id]);
    return idx === -1 ? STEPS.length : idx;
  }

  function canComplete(step) {
    if (step.field?.kind === "choice") {
      const selected = getAnswer(step.field.key);
      if (!selected) return false;
      if (selected === "other" && !String(getAnswer(step.field.otherKey, "")).trim()) {
        return false;
      }
    }

    if (step.id === "evening") {
      for (const field of EVENING_TEXT_FIELDS) {
        if (!String(getAnswer(field.key, "")).trim()) return false;
      }
      const lookingFor = getAnswer("lookingFor", []);
      if (!Array.isArray(lookingFor) || lookingFor.length === 0) return false;
      if (
        lookingFor.includes("other") &&
        !String(getAnswer("lookingForOther", "")).trim()
      ) {
        return false;
      }
    }

    for (const conf of step.confirmations || []) {
      if (!getAnswer(conf.key)) return false;
    }
    return true;
  }

  function clearTimer() {
    if (timerHandle) {
      clearInterval(timerHandle);
      timerHandle = null;
    }
  }

  function formatTime(totalSeconds) {
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function startTimer(panel, seconds, label) {
    clearTimer();
    let remaining = seconds;
    const display = panel.querySelector(".timer-display");
    const hint = panel.querySelector(".timer-hint");
    panel.classList.add("is-open");
    display.textContent = formatTime(remaining);
    hint.textContent = label;
    timerHandle = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        display.textContent = "00:00";
        hint.textContent = "Time’s up — return gently.";
        clearTimer();
        if (navigator.vibrate) navigator.vibrate(30);
        return;
      }
      display.textContent = formatTime(remaining);
    }, 1000);
  }

  function renderField(step) {
    if (!step.field) return "";
    if (step.field.kind === "choice") {
      const selected = getAnswer(step.field.key, "");
      const options = step.field.options
        .map(
          (opt) => `
          <label class="choice">
            <input type="radio" name="${step.field.key}" value="${opt.id}" ${
              selected === opt.id ? "checked" : ""
            } />
            <span>${opt.label}</span>
          </label>`
        )
        .join("");
      return `
        <div class="choice-grid" data-field="${step.field.key}">
          <p class="field-label">${step.field.label}</p>
          ${step.field.hint ? `<p class="field-hint">${step.field.hint}</p>` : ""}
          ${options}
          <label class="choice">
            <input type="radio" name="${step.field.key}" value="other" ${
              selected === "other" ? "checked" : ""
            } />
            <span>Other</span>
          </label>
          <div class="field" data-other-for="${step.field.key}" ${
            selected === "other" ? "" : "hidden"
          }>
            <label for="${step.field.otherKey}">Describe it</label>
            <input id="${step.field.otherKey}" type="text" maxlength="80" value="${escapeHtml(
              getAnswer(step.field.otherKey, "")
            )}" placeholder="${step.field.otherPlaceholder || ""}" />
          </div>
        </div>`;
    }

    if (step.field.kind === "checks") {
      const selected = getAnswer(step.field.key, []);
      const items = step.field.items
        .map(
          (item) => `
          <label class="choice">
            <input type="checkbox" name="${step.field.key}" value="${item.id}" ${
              selected.includes?.(item.id) ? "checked" : ""
            } />
            <span>${item.label}</span>
          </label>`
        )
        .join("");
      return `
        <div class="choice-grid" data-checks="${step.field.key}">
          <p class="field-label">${step.field.label}</p>
          ${step.field.hint ? `<p class="field-hint">${step.field.hint}</p>` : ""}
          ${items}
          <label class="choice">
            <input type="checkbox" name="${step.field.key}" value="other" ${
              selected.includes?.("other") ? "checked" : ""
            } />
            <span>Something else</span>
          </label>
          <div class="field" data-other-for="${step.field.key}" ${
            selected.includes?.("other") ? "" : "hidden"
          }>
            <label for="${step.field.otherKey}">What else?</label>
            <input id="${step.field.otherKey}" type="text" maxlength="80" value="${escapeHtml(
              getAnswer(step.field.otherKey, "")
            )}" placeholder="${step.field.otherPlaceholder || ""}" />
          </div>
        </div>`;
    }
    return "";
  }

  function renderEveningFields() {
    return EVENING_TEXT_FIELDS.map(
      (field) => `
      <div class="field">
        <label for="${field.key}">${field.label}</label>
        <p class="field-hint">${field.hint}</p>
        <textarea id="${field.key}" maxlength="280" placeholder="A short note is enough">${escapeHtml(
          getAnswer(field.key, "")
        )}</textarea>
      </div>`
    ).join("");
  }

  function renderStepBody(step) {
    return `
      <div class="ask-block">
        <p class="ask">${escapeHtml(step.ask)}</p>
        <p class="why"><span>Why</span> ${escapeHtml(step.why)}</p>
      </div>
      <ol class="how-list">
        ${(step.how || []).map((item) => `<li>${escapeHtml(item)}</li>`).join("")}
      </ol>
      ${
        step.softQuote
          ? `<div class="soft-box"><p class="quote">“${escapeHtml(step.softQuote)}”</p></div>`
          : ""
      }
      ${
        step.cues
          ? `<ul class="cue-list">${step.cues
              .map((cue) => `<li>${escapeHtml(cue)}</li>`)
              .join("")}</ul>`
          : ""
      }
      ${
        step.links
          ? `<div class="helper-row">${step.links
              .map(
                (link) =>
                  `<a class="link-chip" href="${link.href}" target="_blank" rel="noopener noreferrer">${link.label} ↗</a>`
              )
              .join("")}</div>`
          : ""
      }
      ${
        step.timers
          ? `<div class="helper-row">${step.timers
              .map(
                (timer) =>
                  `<button type="button" class="timer-chip" data-timer="${timer.id}" data-seconds="${timer.seconds}" data-label="${timer.label}">${timer.label}</button>`
              )
              .join("")}</div>
            <div class="timer-panel" data-timer-panel>
              <p class="timer-display">00:00</p>
              <p class="timer-hint"></p>
            </div>`
          : ""
      }
      ${step.id === "evening" ? renderEveningFields() : ""}
      ${renderField(step)}
      ${(step.confirmations || [])
        .map(
          (conf) => `
          <label class="subcheck">
            <input type="checkbox" data-confirm="${conf.key}" ${
              getAnswer(conf.key) ? "checked" : ""
            } />
            <span>${conf.label}</span>
          </label>`
        )
        .join("")}
      <div class="step-actions">
        <button type="button" class="btn btn-primary" data-complete="${step.id}" ${
          canComplete(step) ? "" : "disabled"
        }>
          ${step.completeLabel}
        </button>
      </div>`;
  }

  function isDayComplete() {
    return completedCount(state.completed) === STEPS.length;
  }

  function paint() {
    updateProgress();
    const stepsRoot = root.querySelector("#steps");
    const hero = root.querySelector("#hero-card");
    const complete = root.querySelector("#complete-card");
    const footer = root.querySelector("#routine-footer");
    const notes = root.querySelector("#journal-notes");

    if (notes && notes.value !== (state.journal_notes || "")) {
      // keep user typing unless first paint
    }

    if (!state.started) {
      hero.hidden = false;
      stepsRoot.hidden = true;
      complete.hidden = true;
      footer.hidden = true;
      return;
    }

    hero.hidden = true;
    footer.hidden = false;

    if (isDayComplete()) {
      stepsRoot.hidden = true;
      complete.hidden = false;
      const notesEl = root.querySelector("#journal-notes");
      if (notesEl) notesEl.value = state.journal_notes || "";
      return;
    }

    complete.hidden = true;
    stepsRoot.hidden = false;
    const activeIndex = firstIncompleteIndex();

    stepsRoot.innerHTML = STEPS.map((step, index) => {
      const done = Boolean(state.completed[step.id]);
      const active = index === activeIndex;
      const locked = index > activeIndex;
      const status = done ? "Done" : active ? "Now" : "Later";
      return `
        <li class="step ${done ? "is-done" : ""} ${active ? "is-active" : ""} ${
          locked ? "is-locked" : ""
        }" data-step="${step.id}">
          <div class="step-header">
            <span class="step-index">${done ? "✓" : step.number}</span>
            <span class="step-title-wrap">
              <p class="step-phase">${step.phase}</p>
              <p class="step-title">${step.title}</p>
            </span>
            <span class="step-status">${status}</span>
          </div>
          ${active ? `<div class="step-body">${renderStepBody(step)}</div>` : ""}
        </li>`;
    }).join("");

    bindStepEvents();
    const active = stepsRoot.querySelector(".step.is-active");
    active?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function refreshCompleteButton() {
    const active = root.querySelector(".step.is-active");
    if (!active) return;
    const stepId = active.dataset.step;
    const step = STEPS.find((s) => s.id === stepId);
    if (!step) return;
    const btn = active.querySelector(`[data-complete="${step.id}"]`);
    if (btn) btn.disabled = !canComplete(step);

    if (step.field?.allowOther) {
      const selected = getAnswer(step.field.key);
      const otherWrap = active.querySelector(`[data-other-for="${step.field.key}"]`);
      if (otherWrap) {
        const show =
          step.field.kind === "checks"
            ? Array.isArray(selected) && selected.includes("other")
            : selected === "other";
        otherWrap.hidden = !show;
      }
    }
  }

  function bindStepEvents() {
    root.querySelectorAll("[data-complete]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const stepId = btn.getAttribute("data-complete");
        const step = STEPS.find((s) => s.id === stepId);
        if (!step || !canComplete(step)) return;
        state.completed = { ...state.completed, [stepId]: true };
        clearTimer();
        persist();
        paint();
      });
    });

    root.querySelectorAll("[data-confirm]").forEach((input) => {
      input.addEventListener("change", () => {
        setAnswer(input.getAttribute("data-confirm"), input.checked);
      });
    });

    root.querySelectorAll("[data-field]").forEach((group) => {
      const key = group.getAttribute("data-field");
      group.querySelectorAll(`input[name="${key}"]`).forEach((input) => {
        input.addEventListener("change", () => setAnswer(key, input.value));
      });
    });

    root.querySelectorAll("[data-checks]").forEach((group) => {
      const key = group.getAttribute("data-checks");
      group.querySelectorAll(`input[name="${key}"]`).forEach((input) => {
        input.addEventListener("change", () => {
          const checked = [
            ...group.querySelectorAll(`input[name="${key}"]:checked`),
          ].map((el) => el.value);
          setAnswer(key, checked);
        });
      });
    });

    EVENING_TEXT_FIELDS.forEach((field) => {
      const input = root.querySelector(`#${field.key}`);
      input?.addEventListener("input", () => setAnswer(field.key, input.value));
    });

    STEPS.forEach((step) => {
      if (!step.field?.otherKey) return;
      const input = root.querySelector(`#${step.field.otherKey}`);
      input?.addEventListener("input", () =>
        setAnswer(step.field.otherKey, input.value)
      );
    });

    root.querySelectorAll("[data-timer]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const panel = btn.closest(".step-body")?.querySelector("[data-timer-panel]");
        if (!panel) return;
        startTimer(
          panel,
          Number(btn.getAttribute("data-seconds")),
          btn.getAttribute("data-label") || "Timer"
        );
      });
    });
  }

  root.innerHTML = `
    <header class="topbar">
      <div class="brand-block">
        <p class="brand">Learn to Stay</p>
        <p class="date-line">${formatLongDate()} · ${escapeHtml(
          profile.display_name || profile.username
        )}</p>
      </div>
      <div class="progress-wrap" aria-label="Daily progress">
        <div class="progress-track"><div class="progress-fill" id="progress-fill"></div></div>
        <p class="progress-label" id="progress-label">0 / 7</p>
      </div>
    </header>

    <nav class="app-nav" aria-label="Main">
      <button type="button" class="nav-btn is-active" data-nav="today">Today</button>
      <button type="button" class="nav-btn" data-nav="journal">Journal</button>
      <button type="button" class="nav-btn" data-nav="signout">Sign out</button>
    </nav>

    <main class="shell">
      <p class="sync-hint" id="sync-hint">Ready</p>

      <section class="hero-card" id="hero-card">
        <p class="eyebrow">Daily practice</p>
        <h1>One thing at a time.</h1>
        <p class="lede">The goal is not perfect calm. Practice choosing where your attention goes.</p>
        <p class="mantra" aria-label="Practice mantra">
          <span>Notice</span><span class="dot">→</span>
          <span>Pause</span><span class="dot">→</span>
          <span>Choose</span><span class="dot">→</span>
          <span>Stay</span>
        </p>
        <button type="button" class="btn btn-primary" id="begin-btn">Begin today</button>
      </section>

      <ol class="steps" id="steps" hidden></ol>

      <section class="complete-card" id="complete-card" hidden>
        <p class="eyebrow">You returned</p>
        <h2>That’s the practice.</h2>
        <p class="lede">Every return is a repetition. You’re training the ability to stay.</p>
        <blockquote class="rule">I don’t have to be perfect. If I get distracted — I return.</blockquote>
        <div class="field">
          <label for="journal-notes">Anything else to remember about today?</label>
          <p class="field-hint">Optional. This becomes part of your private journal entry for today.</p>
          <textarea id="journal-notes" maxlength="2000" placeholder="A feeling, a win, a pattern…">${escapeHtml(
            state.journal_notes || ""
          )}</textarea>
        </div>
        <div class="step-actions">
          <button type="button" class="btn btn-primary" id="open-journal-btn">Open journal calendar</button>
          <button type="button" class="btn btn-ghost" id="review-btn">Review today’s steps</button>
        </div>
      </section>
    </main>

    <footer class="footer" id="routine-footer" hidden>
      <button type="button" class="text-btn" id="reset-btn">Start fresh for today</button>
    </footer>

    <dialog class="modal" id="reset-dialog">
      <form method="dialog" class="modal-card">
        <h3>Start fresh?</h3>
        <p>This clears today’s checks and notes in your cloud journal for today only.</p>
        <div class="modal-actions">
          <button value="cancel" class="btn btn-ghost">Keep going</button>
          <button value="confirm" class="btn btn-primary">Reset day</button>
        </div>
      </form>
    </dialog>
  `;

  root.querySelector("#begin-btn").addEventListener("click", () => {
    state.started = true;
    persist();
    paint();
  });

  root.querySelector("#journal-notes")?.addEventListener("input", (event) => {
    state.journal_notes = event.target.value;
    persist();
  });

  root.querySelector("#open-journal-btn")?.addEventListener("click", () => {
    onOpenJournal?.();
  });

  root.querySelector("#review-btn")?.addEventListener("click", () => {
    const stepsRoot = root.querySelector("#steps");
    const complete = root.querySelector("#complete-card");
    complete.hidden = true;
    stepsRoot.hidden = false;
    stepsRoot.innerHTML = STEPS.map((step) => {
      return `
        <li class="step is-done">
          <div class="step-header">
            <span class="step-index">✓</span>
            <span class="step-title-wrap">
              <p class="step-phase">${step.phase}</p>
              <p class="step-title">${step.title}</p>
            </span>
            <span class="step-status">Done</span>
          </div>
        </li>`;
    }).join("");
  });

  root.querySelector("#reset-btn").addEventListener("click", () => {
    root.querySelector("#reset-dialog").showModal();
  });

  root.querySelector("#reset-dialog").addEventListener("close", async (event) => {
    if (event.target.returnValue !== "confirm") return;
    clearTimer();
    state = emptyEntry(todayKey());
    state.started = false;
    await upsertEntry(profile.id, state);
    onEntryChange?.(state);
    paint();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  paint();

  return {
    destroy() {
      clearTimer();
    },
  };
}
