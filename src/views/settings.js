import { escapeHtml } from "../lib/dom.js";
import { saveSettings } from "../lib/settings.js";
import { setSoundEnabled } from "../lib/sound.js";
import {
  PILATES_RECOMMENDATION,
  hasPilatesProgram,
  normalizePilatesProgram,
  pilatesProgramKey,
} from "../lib/pilates.js";
import { todayKey } from "../lib/dates.js";

export function renderSettings(root, { profile, settings, onSettingsChange, onSignOut }) {
  let current = {
    ...settings,
    customDurations: [...settings.customDurations],
    pilatesProgram: normalizePilatesProgram(settings.pilatesProgram),
  };
  let status = "";

  async function persist() {
    status = "Saving…";
    paintStatus();
    try {
      await saveSettings(profile.id, current);
      setSoundEnabled(current.soundOn);
      onSettingsChange?.(current);
      status = "Saved";
    } catch (err) {
      status = err.message || "Could not save";
    }
    paintStatus();
  }

  function paintStatus() {
    const hint = root.querySelector("#settings-status");
    if (hint) hint.textContent = status;
  }

  function durationsHtml() {
    if (!current.customDurations.length) {
      return `<p class="muted">No custom lengths yet. Add one below — it appears on every timed practice.</p>`;
    }
    return current.customDurations
      .map(
        (min) => `
        <span class="duration-chip">
          ${min} min
          <button type="button" class="duration-remove" data-remove-duration="${min}" aria-label="Remove ${min} minutes">×</button>
        </span>`
      )
      .join("");
  }

  function pilatesHtml() {
    const program = current.pilatesProgram;
    const locked = hasPilatesProgram(program);
    return `
      <p class="field-hint">
        Lock one program and repeat it. Mastery here means staying with the familiar —
        not collecting new workouts.
      </p>
      <div class="soft-box">
        <p class="field-label">Recommended for this practice</p>
        <p class="quote">${escapeHtml(PILATES_RECOMMENDATION.name)}</p>
        <p class="field-hint">${escapeHtml(PILATES_RECOMMENDATION.why)}</p>
        <button type="button" class="btn btn-ghost" id="use-pilates-rec">
          Use this recommendation
        </button>
      </div>
      <div class="field">
        <label for="pilates-name">Program name</label>
        <input id="pilates-name" maxlength="120" value="${escapeHtml(
          program.name
        )}" placeholder="e.g. Move with Nicole — 10 min beginner" />
      </div>
      <div class="field">
        <label for="pilates-url">Video / program link</label>
        <input id="pilates-url" type="url" maxlength="500" value="${escapeHtml(
          program.url
        )}" placeholder="Paste the exact YouTube link of ONE video" />
        <p class="field-hint">Paste the specific video URL, not a search page — so you open the same one every day.</p>
      </div>
      ${
        locked
          ? `<p class="field-hint">Locked since ${escapeHtml(
              program.lockedAt || "today"
            )}. Changing the name or link starts a new mastery streak.</p>`
          : `<p class="muted">No program locked yet — save one to start tracking.</p>`
      }
      <div class="step-actions">
        <button type="button" class="btn btn-primary" id="save-pilates-btn">
          ${locked ? "Update locked program" : "Lock this program"}
        </button>
        ${
          locked
            ? `<button type="button" class="btn btn-ghost" id="clear-pilates-btn">Clear program</button>`
            : ""
        }
      </div>
    `;
  }

  function paint() {
    root.innerHTML = `
      <header class="topbar">
        <div class="brand-block">
          <p class="brand">Settings</p>
          <p class="date-line">${escapeHtml(profile.display_name || profile.username)}</p>
        </div>
        <p class="sync-hint" id="settings-status">${escapeHtml(status)}</p>
      </header>

      <nav class="app-nav" aria-label="Main">
        <button type="button" class="nav-btn" data-nav="today">Today</button>
        <button type="button" class="nav-btn" data-nav="journal">Journal</button>
        <button type="button" class="nav-btn" data-nav="progress">Progress</button>
        <button type="button" class="nav-btn is-active" data-nav="settings">Settings</button>
      </nav>

      <main class="shell">
        <section class="panel-card">
          <p class="eyebrow">Pilates mastery</p>
          <h3>My Pilates program</h3>
          ${pilatesHtml()}
        </section>

        <section class="panel-card">
          <p class="eyebrow">Timers</p>
          <h3>Custom timer lengths</h3>
          <p class="field-hint">These show up as extra options on every timed practice, next to the built-in lengths.</p>
          <div class="duration-list" id="duration-list">${durationsHtml()}</div>
          <div class="duration-add">
            <div class="field">
              <label for="new-duration">Add a length (minutes)</label>
              <input id="new-duration" type="number" inputmode="numeric" min="1" max="240" placeholder="e.g. 90" />
            </div>
            <button type="button" class="btn btn-ghost" id="add-duration-btn">Add</button>
          </div>
        </section>

        <section class="panel-card">
          <p class="eyebrow">Sounds</p>
          <h3>Celebration chimes</h3>
          <label class="subcheck">
            <input type="checkbox" id="sound-toggle" ${current.soundOn ? "checked" : ""} />
            <span>Play a soft chime when a practice or timer finishes</span>
          </label>
        </section>

        <section class="panel-card">
          <p class="eyebrow">Account</p>
          <h3>Signed in as ${escapeHtml(profile.username)}</h3>
          <p class="field-hint">Your journal is private to this account and syncs wherever you sign in.</p>
          <button type="button" class="btn btn-ghost" id="signout-btn">Sign out</button>
        </section>
      </main>
    `;

    root.querySelector("#use-pilates-rec")?.addEventListener("click", () => {
      root.querySelector("#pilates-name").value = PILATES_RECOMMENDATION.name;
      root.querySelector("#pilates-url").value = PILATES_RECOMMENDATION.url;
      status = "Recommendation filled in — paste the exact video link when you pick one, then lock.";
      paintStatus();
    });

    root.querySelector("#save-pilates-btn")?.addEventListener("click", () => {
      const name = root.querySelector("#pilates-name").value.trim();
      const url = root.querySelector("#pilates-url").value.trim();
      if (!name) {
        status = "Give the program a name first.";
        paintStatus();
        return;
      }
      const next = { name, url, lockedAt: todayKey() };
      const changed =
        pilatesProgramKey(next) !== pilatesProgramKey(current.pilatesProgram);
      if (
        changed &&
        hasPilatesProgram(current.pilatesProgram) &&
        !window.confirm(
          "Changing your locked program starts a new mastery streak. Keep going?"
        )
      ) {
        return;
      }
      current.pilatesProgram = {
        ...next,
        lockedAt: changed
          ? todayKey()
          : current.pilatesProgram.lockedAt || todayKey(),
      };
      persist();
      paint();
    });

    root.querySelector("#clear-pilates-btn")?.addEventListener("click", () => {
      if (!window.confirm("Clear the locked Pilates program?")) return;
      current.pilatesProgram = normalizePilatesProgram({});
      persist();
      paint();
    });

    root.querySelector("#add-duration-btn").addEventListener("click", () => {
      const input = root.querySelector("#new-duration");
      const minutes = Math.round(Number(input.value));
      if (!Number.isFinite(minutes) || minutes < 1 || minutes > 240) {
        status = "Enter a length between 1 and 240 minutes.";
        paintStatus();
        return;
      }
      if (!current.customDurations.includes(minutes)) {
        current.customDurations = [...current.customDurations, minutes].sort(
          (a, b) => a - b
        );
        persist();
      }
      input.value = "";
      paint();
    });

    root.querySelectorAll("[data-remove-duration]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const minutes = Number(btn.getAttribute("data-remove-duration"));
        current.customDurations = current.customDurations.filter((m) => m !== minutes);
        persist();
        paint();
      });
    });

    root.querySelector("#sound-toggle").addEventListener("change", (event) => {
      current.soundOn = event.target.checked;
      persist();
    });

    root.querySelector("#signout-btn").addEventListener("click", () => onSignOut?.());
  }

  paint();
}
