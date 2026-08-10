import { STEPS, EVENING_TEXT_FIELDS } from "../data/routine.js";
import { debounce, escapeHtml } from "../lib/dom.js";
import { formatLongDate, todayKey } from "../lib/dates.js";
import { emptyEntry, upsertEntry, completedCount } from "../lib/entries.js";
import {
  loadActiveTimer,
  saveActiveTimer,
  startActiveTimer,
  registerCheckback,
  remainingSeconds,
  elapsedSeconds,
  recordSession,
  secondsForStep,
} from "../lib/sessions.js";
import { durationsForStep } from "../lib/settings.js";
import {
  hasPilatesProgram,
  pilatesProgramKey,
} from "../lib/pilates.js";
import { uploadProofPhoto, signPhotoUrls } from "../lib/photos.js";
import { playStepChime, playDayChime, playTimerDone } from "../lib/sound.js";
import { celebrate, bunnySvg } from "../lib/bunny.js";
import { wordCount, formatClock, formatMinutes } from "../lib/text.js";
import { redoStepState, softResetDayState } from "../lib/step-reset.js";

export function renderRoutine(root, {
  profile,
  settings,
  entry,
  sessions,
  onEntryChange,
  onOpenJournal,
}) {
  let state = {
    ...emptyEntry(entry?.entry_date || todayKey()),
    ...entry,
    completed: { ...(entry?.completed || {}) },
    answers: { ...(entry?.answers || {}) },
    photos: [...(entry?.photos || [])],
  };

  let sessionsToday = [...(sessions || [])];
  let activeTimer = loadActiveTimer();
  let tickHandle = null;
  let pauseHandle = null;
  let recordingTimer = false;
  /** Completed step ids currently expanded for review / redo. */
  let expandedDone = new Set();

  function isPhoneAwayRunning() {
    if (!activeTimer) return false;
    const step = STEPS.find((s) => s.id === activeTimer.stepId);
    return Boolean(step?.phoneAway);
  }

  function totalCheckbacksToday() {
    const saved = Number(state.answers.phoneAwayCheckbacks || 0);
    const live = isPhoneAwayRunning() ? activeTimer.checkbacks || 0 : 0;
    return saved + live;
  }

  const persist = debounce(async () => {
    try {
      const saved = await upsertEntry(profile.id, state);
      state = {
        ...state,
        ...saved,
        completed: saved.completed || {},
        answers: saved.answers || {},
        photos: saved.photos || [],
      };
      onEntryChange?.(state);
      updateSyncHint("Saved");
    } catch (err) {
      updateSyncHint(err.message || "Could not save", true);
    }
  }, 350);

  // ---------- helpers ----------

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
    refreshActiveControls();
  }

  function firstIncompleteIndex() {
    const idx = STEPS.findIndex((step) => !state.completed[step.id]);
    return idx === -1 ? STEPS.length : idx;
  }

  function recordedSecondsFor(stepId) {
    return secondsForStep(sessionsToday, stepId);
  }

  function canComplete(step) {
    if (step.minSeconds && recordedSecondsFor(step.id) < step.minSeconds) {
      return false;
    }

    if (step.field?.kind === "choice") {
      const selected = getAnswer(step.field.key);
      if (!selected) return false;
      if (selected === "other" && !String(getAnswer(step.field.otherKey, "")).trim()) {
        return false;
      }
    }

    if (step.id === "evening") {
      for (const field of EVENING_TEXT_FIELDS) {
        if (wordCount(getAnswer(field.key, "")) < field.minWords) return false;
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
      if (
        conf.key === "usedLockedProgram" &&
        !hasPilatesProgram(settings.pilatesProgram)
      ) {
        continue;
      }
      if (!getAnswer(conf.key)) return false;
    }
    return true;
  }

  function pilatesProgramHtml(step) {
    if (step.id !== "pilates") return "";
    const program = settings.pilatesProgram;
    if (!hasPilatesProgram(program)) {
      return `
        <div class="soft-box">
          <p class="quote">Lock your Pilates program first</p>
          <p class="field-hint">Settings → My Pilates program. Same video every day is how mastery is tracked. Until it’s locked, this step still works — but it won’t count toward your same-program streak.</p>
          <button type="button" class="btn btn-ghost" data-nav="settings">Open Settings</button>
        </div>`;
    }
    return `
      <div class="soft-box pilates-lock">
        <p class="field-label">Today’s locked program</p>
        <p class="quote">${escapeHtml(program.name)}</p>
        ${
          program.url
            ? `<div class="helper-row">
                <a class="link-chip" href="${escapeHtml(
                  program.url
                )}" target="_blank" rel="noopener noreferrer">Open my program ↗</a>
              </div>`
            : `<p class="field-hint">No link saved — open the same video you always use.</p>`
        }
        <p class="field-hint">Stay with this one. Switching videos is a form of switching attention.</p>
      </div>`;
  }

  // ---------- timer engine (wall-clock, reload-safe) ----------

  function stopTicking() {
    if (tickHandle) {
      clearInterval(tickHandle);
      tickHandle = null;
    }
  }

  async function finishTimer(completed) {
    if (!activeTimer || recordingTimer) return;
    recordingTimer = true;
    const timer = activeTimer;
    const wasPhoneAway = STEPS.find((s) => s.id === timer.stepId)?.phoneAway;
    activeTimer = null;
    saveActiveTimer(null);
    stopTicking();
    try {
      const session = await recordSession(profile.id, todayKey(), timer, completed);
      sessionsToday = [...sessionsToday, session];

      if (wasPhoneAway && timer.checkbacks) {
        const prev = Number(state.answers.phoneAwayCheckbacks || 0);
        state.answers = {
          ...state.answers,
          phoneAwayCheckbacks: prev + timer.checkbacks,
        };
        persist();
      }

      if (completed) playTimerDone();
      const checkNote =
        wasPhoneAway && timer.checkbacks
          ? ` · ${timer.checkbacks} urge${timer.checkbacks === 1 ? "" : "s"} noticed`
          : "";
      updateSyncHint(
        completed
          ? `${wasPhoneAway ? "Phone-free stretch" : "Timer"} finished — time recorded${checkNote}.`
          : `Stopped early — ${formatMinutes(session.actual_seconds)} still recorded${checkNote}.`
      );
    } catch (err) {
      updateSyncHint(err.message || "Could not record the session", true);
    }
    recordingTimer = false;
    paint();
  }

  function startTicking() {
    stopTicking();
    if (!activeTimer) return;
    tickHandle = setInterval(() => {
      if (!activeTimer) return stopTicking();
      if (remainingSeconds(activeTimer) <= 0) {
        finishTimer(true);
        return;
      }
      if (isPhoneAwayRunning()) updatePhoneAwayLiveUi();
      else {
        updateTimerBar();
        refreshActiveControls();
      }
    }, 1000);
  }

  function startTimer(stepId, minutes) {
    if (activeTimer) return; // one timer at a time — that's the point
    const step = STEPS.find((s) => s.id === stepId);
    if (step?.phoneAway && !getAnswer("phoneAwayReady")) {
      updateSyncHint(
        "Put the phone out of reach first, then check the box under the timer options.",
        true
      );
      return;
    }
    activeTimer = startActiveTimer(stepId, Math.round(minutes * 60), {
      phoneAway: Boolean(step?.phoneAway),
    });
    startTicking();
    paint();
  }

  function notePhoneAwayCheckback() {
    if (!isPhoneAwayRunning()) return;
    // Ignore the moment right after starting (user still putting phone down).
    if (elapsedSeconds(activeTimer) < 8) return;
    activeTimer = registerCheckback(activeTimer);
    updatePhoneAwayLiveUi();
  }

  function updatePhoneAwayLiveUi() {
    const clock = root.querySelector(".phone-away-clock");
    if (clock && activeTimer) {
      clock.textContent = formatClock(remainingSeconds(activeTimer));
    }
    const count = root.querySelector("#away-checkback-count");
    if (count && activeTimer) {
      const n = activeTimer.checkbacks || 0;
      count.textContent =
        n === 0
          ? "No early opens yet — leave the phone alone if you can."
          : `${n} early open${n === 1 ? "" : "s"} noticed. Each one is a practice of returning.`;
    }
    updateTimerBar();
  }

  function updateTimerBar() {
    if (isPhoneAwayRunning()) {
      updatePhoneAwayLiveUi();
      return;
    }
    const bar = root.querySelector("#timer-bar");
    if (!bar || !activeTimer) return;
    const display = bar.querySelector(".timer-bar-clock");
    if (display) display.textContent = formatClock(remainingSeconds(activeTimer));
  }

  function timerBarHtml() {
    if (!activeTimer || isPhoneAwayRunning()) return "";
    const step = STEPS.find((s) => s.id === activeTimer.stepId);
    return `
      <div class="timer-bar" id="timer-bar" role="timer" aria-live="off">
        <div class="timer-bar-info">
          <p class="timer-bar-step">${escapeHtml(step?.title || "Focus")}</p>
          <p class="timer-bar-clock">${formatClock(remainingSeconds(activeTimer))}</p>
        </div>
        <button type="button" class="btn-small" id="stop-timer-btn">Stop early</button>
      </div>`;
  }

  function phoneAwayRunningHtml() {
    const n = activeTimer?.checkbacks || 0;
    return `
      <li class="step is-active phone-away-card">
        <div class="step-body phone-away-body">
          <div class="hero-bunny">${bunnySvg(96)}</div>
          <p class="eyebrow">Phone-free stretch</p>
          <h2 class="phone-away-clock">${formatClock(remainingSeconds(activeTimer))}</h2>
          <p class="ask">You’re looking at the phone.</p>
          <p class="why"><span>Practice</span> Notice the urge. Put it back. The timer keeps running either way.</p>
          <p class="field-hint" id="away-checkback-count">
            ${
              n === 0
                ? "No early opens yet — leave the phone alone if you can."
                : `${n} early open${n === 1 ? "" : "s"} noticed. Each one is a practice of returning.`
            }
          </p>
          <div class="step-actions">
            <button type="button" class="btn btn-primary" id="put-back-btn">
              Put it back · keep timer running
            </button>
            <button type="button" class="btn btn-ghost" id="stop-away-btn">
              Stop early
            </button>
          </div>
          <p class="field-hint gate-hint">
            The most effective version: phone in another room, this screen closed, come back when the chime finishes.
          </p>
        </div>
      </li>`;
  }

  function onVisibilityChange() {
    if (document.visibilityState === "visible") {
      notePhoneAwayCheckback();
    }
  }

  document.addEventListener("visibilitychange", onVisibilityChange);

  // If a timer was running and finished while the app was closed, honor it.
  if (activeTimer && remainingSeconds(activeTimer) <= 0) {
    finishTimer(true);
  } else if (activeTimer) {
    startTicking();
  }

  // ---------- step rendering ----------

  function timedProgressHtml(step) {
    if (!step.minSeconds) return "";
    const recorded = recordedSecondsFor(step.id);
    const pct = Math.min(100, Math.round((recorded / step.minSeconds) * 100));
    const met = recorded >= step.minSeconds;
    const checkbacks = step.phoneAway ? totalCheckbacksToday() : 0;
    return `
      <div class="record-progress ${met ? "is-met" : ""}">
        <div class="record-track"><div class="record-fill" style="width:${pct}%"></div></div>
        <p class="record-label">
          ${met
            ? `Recorded: ${formatMinutes(recorded)} — minimum met ✓`
            : `Recorded today: ${formatMinutes(recorded)} of ${formatMinutes(step.minSeconds)} needed`}
        </p>
        ${
          step.phoneAway
            ? `<p class="field-hint">Early opens noticed today: <strong>${checkbacks}</strong> — lower over time is real progress.</p>`
            : ""
        }
      </div>`;
  }

  function timerChipsHtml(step) {
    const durations = durationsForStep(step, settings);
    if (!durations.length && !step.pauseTimer) return "";
    const ready = !step.phoneAway || Boolean(getAnswer("phoneAwayReady"));
    const chips = durations
      .map(
        (min) =>
          `<button type="button" class="timer-chip" data-start-timer="${step.id}" data-minutes="${min}" ${
            activeTimer || !ready ? "disabled" : ""
          }>${min} min</button>`
      )
      .join("");
    const pause = step.pauseTimer
      ? `<button type="button" class="timer-chip" data-pause-timer="${step.pauseTimer.seconds}" ${
          activeTimer ? "disabled" : ""
        }>${step.pauseTimer.label}</button>`
      : "";
    const commitment = step.phoneAway
      ? `<label class="subcheck">
          <input type="checkbox" data-away-ready ${
            getAnswer("phoneAwayReady") ? "checked" : ""
          } />
          <span>My phone is already out of reach — not in my hand</span>
        </label>`
      : "";
    const hint = step.phoneAway
      ? `<p class="field-hint">Check the box, start a timer, then leave this app. Opening it early is logged as an urge — not a failure. Time keeps counting with the screen off.</p>`
      : durations.length
        ? `<p class="field-hint">Pick a length and let it run — time only counts while the timer is running. Add your own lengths in Settings.</p>`
        : "";
    return `
      ${commitment}
      <div class="helper-row">${chips}${pause}</div>
      ${step.pauseTimer ? `<div class="timer-panel" data-pause-panel><p class="timer-display">00:00</p><p class="timer-hint"></p></div>` : ""}
      ${hint}`;
  }

  function photoSectionHtml(step) {
    if (!step.allowPhoto) return "";
    const stepPhotos = state.photos.filter((p) => p.step_id === step.id);
    return `
      <div class="photo-section" data-photo-step="${step.id}">
        <p class="field-label">Photo proof</p>
        <p class="field-hint">${escapeHtml(step.photoPrompt || "Optional: add a photo.")}</p>
        <div class="photo-thumbs" data-photo-thumbs>${
          stepPhotos.length
            ? `<p class="muted">${stepPhotos.length} photo${stepPhotos.length > 1 ? "s" : ""} attached ✓</p>`
            : ""
        }</div>
        <label class="link-chip photo-add">
          Add photo
          <input type="file" accept="image/*" capture="environment" data-photo-input="${step.id}" hidden />
        </label>
      </div>`;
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

  function eveningFieldsHtml() {
    return `
      <div class="soft-box mic-tip">
        <p><strong>Tip:</strong> tap the microphone on your keyboard and speak your answers — talking often surfaces more than typing.</p>
      </div>
      ${EVENING_TEXT_FIELDS.map((field) => {
        const value = getAnswer(field.key, "");
        const words = wordCount(value);
        const met = words >= field.minWords;
        return `
        <div class="field reflection-field is-${field.tone}">
          <label for="${field.key}">${field.label}</label>
          <p class="field-hint">${field.hint}</p>
          <textarea id="${field.key}" maxlength="1200" placeholder="Full sentences help — speak or type">${escapeHtml(
            value
          )}</textarea>
          <p class="word-counter ${met ? "is-met" : ""}" data-counter="${field.key}">
            ${words} / ${field.minWords} words${met ? " ✓" : ""}
          </p>
        </div>`;
      }).join("")}`;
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
      ${pilatesProgramHtml(step)}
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
      ${timerChipsHtml(step)}
      ${timedProgressHtml(step)}
      ${step.id === "evening" ? eveningFieldsHtml() : ""}
      ${renderField(step)}
      ${photoSectionHtml(step)}
      ${(step.confirmations || [])
        .filter(
          (conf) =>
            conf.key !== "usedLockedProgram" ||
            hasPilatesProgram(settings.pilatesProgram)
        )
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
        ${
          step.minSeconds && recordedSecondsFor(step.id) < step.minSeconds
            ? `<p class="field-hint gate-hint">Unlocks after ${formatMinutes(
                step.minSeconds
              )} of recorded timer time — the timer is how the practice becomes real.</p>`
            : ""
        }
      </div>`;
  }

  function isDayComplete() {
    return completedCount(state.completed) === STEPS.length;
  }

  function paint() {
    const done = completedCount(state.completed);
    const fill = root.querySelector("#progress-fill");
    const label = root.querySelector("#progress-label");
    if (fill) fill.style.width = `${Math.round((done / STEPS.length) * 100)}%`;
    if (label) label.textContent = `${done} / ${STEPS.length}`;

    const timerSlot = root.querySelector("#timer-slot");
    if (timerSlot) {
      timerSlot.innerHTML = timerBarHtml();
      timerSlot
        .querySelector("#stop-timer-btn")
        ?.addEventListener("click", () => finishTimer(false));
    }

    const stepsRoot = root.querySelector("#steps");
    const hero = root.querySelector("#hero-card");
    const complete = root.querySelector("#complete-card");
    const footer = root.querySelector("#routine-footer");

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
      if (notesEl && document.activeElement !== notesEl) {
        notesEl.value = state.journal_notes || "";
      }
      return;
    }

    complete.hidden = true;
    stepsRoot.hidden = false;

    // During the phone-free timer, take over the screen — browsing the checklist
    // would defeat the practice.
    if (isPhoneAwayRunning()) {
      stepsRoot.innerHTML = phoneAwayRunningHtml();
      root.querySelector("#put-back-btn")?.addEventListener("click", () => {
        notePhoneAwayCheckback();
        updateSyncHint("Timer still running. Put the phone away and leave this screen.");
      });
      root.querySelector("#stop-away-btn")?.addEventListener("click", () => {
        const ok = window.confirm(
          "Stop the phone-free stretch early? Whatever time you already protected will still be recorded."
        );
        if (ok) finishTimer(false);
      });
      return;
    }

    const activeIndex = firstIncompleteIndex();

    stepsRoot.innerHTML = STEPS.map((step, index) => {
      const done = Boolean(state.completed[step.id]);
      const active = index === activeIndex;
      const locked = !done && index > activeIndex;
      const expanded = active || (done && expandedDone.has(step.id));
      const status = done ? "Done" : active ? "Now" : "Later";
      const redoCount = Number(state.answers?.stepRedos?.[step.id] || 0);
      return `
        <li class="step ${done ? "is-done" : ""} ${active ? "is-active" : ""} ${
          locked ? "is-locked" : ""
        }" data-step="${step.id}">
          <button type="button" class="step-header" data-toggle-step="${step.id}" ${
            done || active ? "" : "disabled"
          }>
            <span class="step-index">${done ? "✓" : step.number}</span>
            <span class="step-title-wrap">
              <p class="step-phase">${step.phase}</p>
              <p class="step-title">${step.title}</p>
            </span>
            <span class="step-status">${status}${
              redoCount ? ` · ${redoCount} redo${redoCount === 1 ? "" : "s"}` : ""
            }</span>
          </button>
          ${
            active
              ? `<div class="step-body">${renderStepBody(step)}</div>`
              : expanded && done
                ? `<div class="step-body redo-body">
                    <p class="field-hint">Mistakes are allowed. Redo clears this step’s checks and editable answers so you can try again.</p>
                    <p class="field-hint"><strong>Kept forever:</strong> timer minutes, phone-free early opens, photos, and how many times you redid a step.</p>
                    <button type="button" class="btn btn-ghost" data-redo-step="${step.id}">
                      Redo this practice
                    </button>
                  </div>`
                : ""
          }
        </li>`;
    }).join("");

    bindStepEvents();
  }

  function refreshActiveControls() {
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

    if (step.id === "evening") {
      for (const field of EVENING_TEXT_FIELDS) {
        const counter = active.querySelector(`[data-counter="${field.key}"]`);
        if (!counter) continue;
        const words = wordCount(getAnswer(field.key, ""));
        const met = words >= field.minWords;
        counter.textContent = `${words} / ${field.minWords} words${met ? " ✓" : ""}`;
        counter.classList.toggle("is-met", met);
      }
    }
  }

  function startPauseTimer(panel, seconds) {
    if (pauseHandle) clearInterval(pauseHandle);
    let remaining = seconds;
    const display = panel.querySelector(".timer-display");
    const hint = panel.querySelector(".timer-hint");
    panel.classList.add("is-open");
    display.textContent = formatClock(remaining);
    hint.textContent = "Stop. Notice. Wait. Then choose.";
    pauseHandle = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        display.textContent = "00:00";
        hint.textContent = "Now choose — either way, you chose.";
        clearInterval(pauseHandle);
        pauseHandle = null;
        if (navigator.vibrate) navigator.vibrate(30);
        return;
      }
      display.textContent = formatClock(remaining);
    }, 1000);
  }

  async function handlePhotoInput(input) {
    const stepId = input.getAttribute("data-photo-input");
    const file = input.files?.[0];
    if (!file) return;
    updateSyncHint("Uploading photo…");
    try {
      const photo = await uploadProofPhoto(profile.id, todayKey(), stepId, file);
      state.photos = [...state.photos, photo];
      persist();
      const section = root.querySelector(`[data-photo-step="${stepId}"] [data-photo-thumbs]`);
      if (section) {
        const urls = await signPhotoUrls(state.photos.filter((p) => p.step_id === stepId));
        section.innerHTML = urls
          .map(
            (p) =>
              `<img class="photo-thumb" src="${p.url}" alt="Proof photo" loading="lazy" />`
          )
          .join("");
      }
      updateSyncHint("Photo attached ✓");
    } catch (err) {
      updateSyncHint(err.message || "Upload failed", true);
    }
    input.value = "";
  }

  function bindStepEvents() {
    root.querySelectorAll("[data-toggle-step]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const stepId = btn.getAttribute("data-toggle-step");
        if (!state.completed[stepId]) return;
        if (expandedDone.has(stepId)) expandedDone.delete(stepId);
        else expandedDone.add(stepId);
        paint();
      });
    });

    root.querySelectorAll("[data-redo-step]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const stepId = btn.getAttribute("data-redo-step");
        const step = STEPS.find((s) => s.id === stepId);
        const ok = window.confirm(
          `Redo “${step?.title || "this practice"}”?\n\nClears this step’s checks and typed answers.\nKeeps: recorded timer time, phone-free early opens, photos, and counts this redo as a return.`
        );
        if (!ok) return;
        state = redoStepState(state, stepId);
        expandedDone.delete(stepId);
        persist();
        updateSyncHint("Step reopened — a redo is still a return.");
        paint();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });

    root.querySelectorAll("[data-complete]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const stepId = btn.getAttribute("data-complete");
        const step = STEPS.find((s) => s.id === stepId);
        if (!step || !canComplete(step)) return;

        if (
          stepId === "pilates" &&
          getAnswer("usedLockedProgram") &&
          hasPilatesProgram(settings.pilatesProgram)
        ) {
          state.answers = {
            ...state.answers,
            pilatesProgramKey: pilatesProgramKey(settings.pilatesProgram),
            pilatesProgramName: settings.pilatesProgram.name,
          };
        }

        state.completed = { ...state.completed, [stepId]: true };
        expandedDone.delete(stepId);
        persist();
        if (isDayComplete()) {
          playDayChime();
          celebrate("day");
        } else {
          playStepChime();
          celebrate("step");
        }
        paint();
      });
    });

    root.querySelectorAll("[data-away-ready]").forEach((input) => {
      input.addEventListener("change", () => {
        setAnswer("phoneAwayReady", input.checked);
        // Re-enable timer chips without a full re-render of the step.
        root.querySelectorAll("[data-start-timer]").forEach((btn) => {
          btn.disabled = Boolean(activeTimer) || !input.checked;
        });
      });
    });

    root.querySelectorAll("[data-start-timer]").forEach((btn) => {
      btn.addEventListener("click", () => {
        startTimer(
          btn.getAttribute("data-start-timer"),
          Number(btn.getAttribute("data-minutes"))
        );
      });
    });

    root.querySelectorAll("[data-pause-timer]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const panel = btn.closest(".step-body")?.querySelector("[data-pause-panel]");
        if (panel) startPauseTimer(panel, Number(btn.getAttribute("data-pause-timer")));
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

    root.querySelectorAll("[data-photo-input]").forEach((input) => {
      input.addEventListener("change", () => handlePhotoInput(input));
    });

    // Load existing photo thumbnails for the active step.
    const activeStep = root.querySelector(".step.is-active");
    if (activeStep) {
      const stepId = activeStep.dataset.step;
      const stepPhotos = state.photos.filter((p) => p.step_id === stepId);
      if (stepPhotos.length) {
        signPhotoUrls(stepPhotos)
          .then((urls) => {
            const thumbs = activeStep.querySelector("[data-photo-thumbs]");
            if (thumbs) {
              thumbs.innerHTML = urls
                .map(
                  (p) =>
                    `<img class="photo-thumb" src="${p.url}" alt="Proof photo" loading="lazy" />`
                )
                .join("");
            }
          })
          .catch(() => {});
      }
    }
  }

  // ---------- static shell ----------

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
        <p class="progress-label" id="progress-label">0 / ${STEPS.length}</p>
      </div>
    </header>

    <nav class="app-nav" aria-label="Main">
      <button type="button" class="nav-btn is-active" data-nav="today">Today</button>
      <button type="button" class="nav-btn" data-nav="journal">Journal</button>
      <button type="button" class="nav-btn" data-nav="progress">Progress</button>
      <button type="button" class="nav-btn" data-nav="settings">Settings</button>
    </nav>

    <div id="timer-slot" class="timer-slot"></div>

    <main class="shell">
      <p class="sync-hint" id="sync-hint">Ready</p>

      <section class="hero-card" id="hero-card">
        <div class="hero-bunny">${bunnySvg(88)}</div>
        <p class="eyebrow">Daily practice</p>
        <h1>One thing at a time.</h1>
        <p class="lede">The goal is not perfect calm. It’s practicing the return — noticing the pull to switch, and gently coming back.</p>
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
        <div class="hero-bunny">${bunnySvg(88, "cheer")}</div>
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
        </div>
      </section>
    </main>

    <footer class="footer" id="routine-footer" hidden>
      <button type="button" class="text-btn" id="reset-btn">Reset today’s checks</button>
    </footer>

    <dialog class="modal" id="reset-dialog">
      <form method="dialog" class="modal-card">
        <h3>Reset today’s checks?</h3>
        <p>Unchecks all steps and clears editable answers. Tip: to fix one mistake, tap a finished step → Redo this practice.</p>
        <p class="field-hint"><strong>Always kept:</strong> timer minutes, phone-free early opens, photos, redo counts, and journal notes.</p>
        <div class="modal-actions">
          <button value="cancel" class="btn btn-ghost">Keep going</button>
          <button value="confirm" class="btn btn-primary">Reset checks</button>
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

  root.querySelector("#reset-btn").addEventListener("click", () => {
    root.querySelector("#reset-dialog").showModal();
  });

  root.querySelector("#reset-dialog").addEventListener("close", async (event) => {
    if (event.target.returnValue !== "confirm") return;
    state = softResetDayState(state, { keepNotes: true, keepPhotos: true });
    expandedDone = new Set();
    await upsertEntry(profile.id, state);
    onEntryChange?.(state);
    updateSyncHint("Checks cleared — recorded time and urges still count.");
    paint();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  paint();

  return {
    destroy() {
      stopTicking();
      if (pauseHandle) clearInterval(pauseHandle);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    },
  };
}
