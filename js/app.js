import { STEPS, EVENING_TEXT_FIELDS } from "./routine-data.js";
import {
  loadState,
  saveState,
  clearToday,
  createEmptyState,
  formatTodayLabel,
} from "./storage.js";

const els = {
  dateLine: document.getElementById("date-line"),
  progressFill: document.getElementById("progress-fill"),
  progressLabel: document.getElementById("progress-label"),
  heroCard: document.getElementById("hero-card"),
  beginBtn: document.getElementById("begin-btn"),
  steps: document.getElementById("steps"),
  completeCard: document.getElementById("complete-card"),
  reviewBtn: document.getElementById("review-btn"),
  footer: document.getElementById("footer"),
  resetBtn: document.getElementById("reset-btn"),
  resetDialog: document.getElementById("reset-dialog"),
};

/** @type {ReturnType<typeof loadState>} */
let state = loadState();

/** @type {ReturnType<typeof setInterval> | null} */
let timerHandle = null;

function completedCount() {
  return STEPS.filter((step) => state.completed[step.id]).length;
}

function firstIncompleteIndex() {
  const idx = STEPS.findIndex((step) => !state.completed[step.id]);
  return idx === -1 ? STEPS.length : idx;
}

function isDayComplete() {
  return completedCount() === STEPS.length;
}

function persist() {
  saveState(state);
}

function updateProgress() {
  const done = completedCount();
  const total = STEPS.length;
  const pct = Math.round((done / total) * 100);
  els.progressFill.style.width = `${pct}%`;
  els.progressLabel.textContent = `${done} / ${total}`;
}

function getAnswer(key, fallback = "") {
  return state.answers[key] ?? fallback;
}

function setAnswer(key, value) {
  state.answers[key] = value;
  persist();
  refreshActiveStepControls();
}

function canComplete(step) {
  if (step.field?.kind === "choice") {
    const selected = getAnswer(step.field.key);
    if (!selected) return false;
    if (selected === "other") {
      const other = String(getAnswer(step.field.otherKey, "")).trim();
      if (!other) return false;
    }
  }

  if (step.id === "evening") {
    for (const field of EVENING_TEXT_FIELDS) {
      if (!String(getAnswer(field.key, "")).trim()) return false;
    }
    const lookingFor = getAnswer("lookingFor", []);
    if (!Array.isArray(lookingFor) || lookingFor.length === 0) return false;
    if (lookingFor.includes("other")) {
      if (!String(getAnswer("lookingForOther", "")).trim()) return false;
    }
  }

  if (step.confirmations?.length) {
    for (const conf of step.confirmations) {
      if (!getAnswer(conf.key)) return false;
    }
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
      panel.classList.add("pulse");
      setTimeout(() => panel.classList.remove("pulse"), 500);
      return;
    }
    display.textContent = formatTime(remaining);
  }, 1000);
}

function renderField(step) {
  if (!step.field) return "";

  if (step.field.kind === "choice") {
    const selected = getAnswer(step.field.key, "");
    const otherValue = getAnswer(step.field.otherKey, "");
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

    const other = step.field.allowOther
      ? `
        <label class="choice">
          <input type="radio" name="${step.field.key}" value="other" ${
          selected === "other" ? "checked" : ""
        } />
          <span>Other</span>
        </label>
        <div class="field" data-other-for="${step.field.key}" ${
          selected === "other" ? "" : 'hidden'
        }>
          <label for="${step.field.otherKey}">What will you stay with?</label>
          <input id="${step.field.otherKey}" type="text" maxlength="80" value="${escapeAttr(
            otherValue
          )}" placeholder="Write it here" />
        </div>`
      : "";

    return `
      <div class="choice-grid" data-field="${step.field.key}">
        <p class="step-phase" style="margin-bottom:0.15rem">${step.field.label}</p>
        ${options}
        ${other}
      </div>`;
  }

  if (step.field.kind === "checks") {
    const selected = getAnswer(step.field.key, []);
    const otherValue = getAnswer(step.field.otherKey, "");
    const items = step.field.items
      .map(
        (item) => `
        <label class="choice">
          <input type="checkbox" name="${step.field.key}" value="${item.id}" ${
          selected.includes(item.id) ? "checked" : ""
        } />
          <span>${item.label}</span>
        </label>`
      )
      .join("");

    const other = step.field.allowOther
      ? `
        <label class="choice">
          <input type="checkbox" name="${step.field.key}" value="other" ${
          selected.includes("other") ? "checked" : ""
        } />
          <span>Something else</span>
        </label>
        <div class="field" data-other-for="${step.field.key}" ${
          selected.includes("other") ? "" : "hidden"
        }>
          <label for="${step.field.otherKey}">What else?</label>
          <input id="${step.field.otherKey}" type="text" maxlength="80" value="${escapeAttr(
            otherValue
          )}" placeholder="Write it here" />
        </div>`
      : "";

    return `
      <div class="choice-grid" data-checks="${step.field.key}">
        <p class="step-phase" style="margin-bottom:0.15rem">${step.field.label}</p>
        ${items}
        ${other}
      </div>`;
  }

  return "";
}

function renderEveningFields() {
  return EVENING_TEXT_FIELDS.map(
    (field) => `
      <div class="field">
        <label for="${field.key}">${field.label}</label>
        <textarea id="${field.key}" maxlength="280" placeholder="A short note is enough">${escapeText(
          getAnswer(field.key, "")
        )}</textarea>
      </div>`
  ).join("");
}

function escapeAttr(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;");
}

function escapeText(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;");
}

function renderStepBody(step) {
  const paragraphs = step.paragraphs
    .map((p) => `<p class="step-copy">${p}</p>`)
    .join("");

  const cues = step.cues?.length
    ? `<ul class="cue-list">${step.cues
        .map((cue) => `<li>${cue}</li>`)
        .join("")}</ul>`
    : "";

  const soft =
    step.softQuote || step.softNotes?.length
      ? `<div class="soft-box">
          ${step.softQuote ? `<p class="quote">“${step.softQuote}”</p>` : ""}
          ${(step.softNotes || [])
            .map((note) => `<p>${note}</p>`)
            .join("")}
        </div>`
      : "";

  const links = step.links?.length
    ? `<div class="helper-row">${step.links
        .map(
          (link) =>
            `<a class="link-chip" href="${link.href}" target="_blank" rel="noopener noreferrer">${link.label} ↗</a>`
        )
        .join("")}</div>`
    : "";

  const timers = step.timers?.length
    ? `<div class="helper-row">
        ${step.timers
          .map(
            (timer) =>
              `<button type="button" class="timer-chip" data-timer="${timer.id}" data-seconds="${timer.seconds}" data-label="${timer.label}">${timer.label}</button>`
          )
          .join("")}
      </div>
      <div class="timer-panel" data-timer-panel>
        <p class="timer-display">00:00</p>
        <p class="timer-hint"></p>
      </div>`
    : "";

  const fieldHtml =
    step.id === "evening"
      ? `${renderEveningFields()}${renderField(step)}`
      : renderField(step);

  const confirmations = (step.confirmations || [])
    .map(
      (conf) => `
      <label class="subcheck">
        <input type="checkbox" data-confirm="${conf.key}" ${
        getAnswer(conf.key) ? "checked" : ""
      } />
        <span>${conf.label}</span>
      </label>`
    )
    .join("");

  return `
    ${paragraphs}
    ${cues}
    ${soft}
    ${links}
    ${timers}
    ${fieldHtml}
    ${confirmations}
    <div class="step-actions">
      <button type="button" class="btn btn-primary" data-complete="${step.id}" ${
        canComplete(step) ? "" : "disabled"
      }>
        ${step.completeLabel}
      </button>
    </div>
  `;
}

function statusFor(step, index, activeIndex) {
  if (state.completed[step.id]) return "Done";
  if (index === activeIndex) return "Now";
  if (index > activeIndex) return "Later";
  return "";
}

function render() {
  els.dateLine.textContent = formatTodayLabel();
  updateProgress();

  if (!state.started) {
    els.heroCard.hidden = false;
    els.steps.hidden = true;
    els.completeCard.hidden = true;
    els.footer.hidden = true;
    return;
  }

  els.heroCard.hidden = true;
  els.footer.hidden = false;

  if (isDayComplete()) {
    els.steps.hidden = true;
    els.completeCard.hidden = false;
    return;
  }

  els.completeCard.hidden = true;
  els.steps.hidden = false;

  const activeIndex = firstIncompleteIndex();
  state.activeIndex = activeIndex;
  persist();

  els.steps.innerHTML = STEPS.map((step, index) => {
    const done = Boolean(state.completed[step.id]);
    const active = index === activeIndex;
    const locked = index > activeIndex;
    const classes = [
      "step",
      done ? "is-done" : "",
      active ? "is-active" : "",
      locked ? "is-locked" : "",
    ]
      .filter(Boolean)
      .join(" ");

    return `
      <li class="${classes}" data-step="${step.id}">
        <button type="button" class="step-header" data-toggle="${step.id}" ${
          done ? "" : "tabindex='-1'"
        } aria-expanded="${active ? "true" : "false"}">
          <span class="step-index">${done ? "✓" : step.number}</span>
          <span class="step-title-wrap">
            <p class="step-phase">${step.phase}</p>
            <p class="step-title">${step.title}</p>
          </span>
          <span class="step-status">${statusFor(step, index, activeIndex)}</span>
        </button>
        ${active ? `<div class="step-body">${renderStepBody(step)}</div>` : ""}
      </li>`;
  }).join("");

  bindStepEvents();
  scrollActiveIntoView();
}

function refreshActiveStepControls() {
  const active = els.steps.querySelector(".step.is-active");
  if (!active) return;
  const stepId = active.dataset.step;
  const step = STEPS.find((s) => s.id === stepId);
  if (!step) return;
  const btn = active.querySelector(`[data-complete="${step.id}"]`);
  if (btn) btn.disabled = !canComplete(step);

  if (step.field?.allowOther) {
    const selected = getAnswer(step.field.key);
    const otherWrap = active.querySelector(
      `[data-other-for="${step.field.key}"]`
    );
    if (otherWrap) {
      const show =
        step.field.kind === "checks"
          ? Array.isArray(selected) && selected.includes("other")
          : selected === "other";
      otherWrap.hidden = !show;
    }
  }
}

function scrollActiveIntoView() {
  const active = els.steps.querySelector(".step.is-active");
  if (!active) return;
  requestAnimationFrame(() => {
    active.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

function bindStepEvents() {
  els.steps.querySelectorAll("[data-complete]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const stepId = btn.getAttribute("data-complete");
      const step = STEPS.find((s) => s.id === stepId);
      if (!step || !canComplete(step)) return;
      state.completed[stepId] = true;
      clearTimer();
      persist();
      render();
    });
  });

  els.steps.querySelectorAll("[data-confirm]").forEach((input) => {
    input.addEventListener("change", () => {
      setAnswer(input.getAttribute("data-confirm"), input.checked);
    });
  });

  els.steps.querySelectorAll("[data-field]").forEach((group) => {
    const key = group.getAttribute("data-field");
    group.querySelectorAll(`input[name="${key}"]`).forEach((input) => {
      input.addEventListener("change", () => {
        setAnswer(key, input.value);
      });
    });
  });

  els.steps.querySelectorAll("[data-checks]").forEach((group) => {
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
    const el = document.getElementById(field.key);
    if (!el) return;
    el.addEventListener("input", () => setAnswer(field.key, el.value));
  });

  STEPS.forEach((step) => {
    if (!step.field?.otherKey) return;
    const el = document.getElementById(step.field.otherKey);
    if (!el) return;
    el.addEventListener("input", () => setAnswer(step.field.otherKey, el.value));
  });

  els.steps.querySelectorAll("[data-timer]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const panel = btn
        .closest(".step-body")
        ?.querySelector("[data-timer-panel]");
      if (!panel) return;
      startTimer(
        panel,
        Number(btn.getAttribute("data-seconds")),
        btn.getAttribute("data-label") || "Timer"
      );
    });
  });

  els.steps.querySelectorAll(".step.is-done .step-header").forEach((header) => {
    header.addEventListener("click", () => {
      // Completed steps stay collapsed; tapping them is a gentle no-op review cue.
      header.classList.add("pulse");
      setTimeout(() => header.classList.remove("pulse"), 400);
    });
  });
}

els.beginBtn.addEventListener("click", () => {
  state.started = true;
  state.activeIndex = firstIncompleteIndex();
  persist();
  render();
});

els.reviewBtn.addEventListener("click", () => {
  els.completeCard.hidden = true;
  els.steps.hidden = false;
  els.steps.innerHTML = STEPS.map((step) => {
    const answers = summarizeAnswers(step);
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
        ${
          answers
            ? `<div class="step-body" style="display:block">
                <div class="soft-box">${answers}</div>
                </div>`
            : ""
        }
      </li>`;
  }).join("");

  const back = document.createElement("div");
  back.style.marginTop = "0.85rem";
  back.innerHTML = `<button type="button" class="btn btn-primary" id="back-complete">Back to closing note</button>`;
  els.steps.appendChild(back);
  document.getElementById("back-complete")?.addEventListener("click", () => {
    render();
  });
});

function summarizeAnswers(step) {
  const bits = [];

  if (step.field?.kind === "choice") {
    const value = getAnswer(step.field.key);
    if (value === "other") {
      bits.push(`<p><strong>Choice:</strong> ${escapeText(getAnswer(step.field.otherKey, "Other"))}</p>`);
    } else if (value) {
      const label =
        step.field.options.find((o) => o.id === value)?.label || value;
      bits.push(`<p><strong>Choice:</strong> ${label}</p>`);
    }
  }

  if (step.id === "evening") {
    for (const field of EVENING_TEXT_FIELDS) {
      const val = String(getAnswer(field.key, "")).trim();
      if (val) bits.push(`<p><strong>${field.label}</strong><br>${escapeText(val)}</p>`);
    }
    const looking = getAnswer("lookingFor", []);
    if (Array.isArray(looking) && looking.length) {
      const labels = looking.map((id) => {
        if (id === "other") return getAnswer("lookingForOther", "Something else");
        return (
          step.field.items.find((item) => item.id === id)?.label || id
        );
      });
      bits.push(`<p><strong>Looking for:</strong> ${escapeText(labels.join(", "))}</p>`);
    }
  }

  for (const conf of step.confirmations || []) {
    if (getAnswer(conf.key)) bits.push(`<p>✓ ${conf.label}</p>`);
  }

  return bits.join("");
}

els.resetBtn.addEventListener("click", () => {
  els.resetDialog.showModal();
});

els.resetDialog.addEventListener("close", () => {
  if (els.resetDialog.returnValue !== "confirm") return;
  clearTimer();
  clearToday();
  state = createEmptyState();
  persist();
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
});

render();
