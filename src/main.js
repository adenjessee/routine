import "./styles.css";
import { supabase } from "./lib/supabase.js";
import { todayKey } from "./lib/dates.js";
import { emptyEntry, getEntryForDate, getProfile } from "./lib/entries.js";
import { listSessionsForDate } from "./lib/sessions.js";
import { withDefaults } from "./lib/settings.js";
import { setSoundEnabled } from "./lib/sound.js";
import { renderAuth } from "./views/auth.js";
import { renderRoutine } from "./views/routine.js";
import { renderJournal } from "./views/journal.js";
import { renderProgress } from "./views/progress.js";
import { renderSettings } from "./views/settings.js";

const app = document.getElementById("app");

/** @type {'auth' | 'today' | 'journal' | 'progress' | 'settings'} */
let screen = "auth";
let profile = null;
let settings = withDefaults();
let todayEntry = null;
let todaySessions = [];
let routineCtl = null;

async function refreshSession() {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    profile = null;
    todayEntry = null;
    screen = "auth";
    return;
  }

  profile = await getProfile();
  if (!profile) {
    await supabase.auth.signOut();
    screen = "auth";
    return;
  }

  settings = withDefaults(profile.settings);
  setSoundEnabled(settings.soundOn);

  [todayEntry, todaySessions] = await Promise.all([
    getEntryForDate(profile.id, todayKey()).then(
      (entry) => entry || emptyEntry(todayKey())
    ),
    listSessionsForDate(profile.id, todayKey()),
  ]);

  if (screen === "auth") screen = "today";
}

function showBoot(message = "Opening your practice…") {
  app.innerHTML = `
    <section class="auth-shell">
      <div class="auth-card boot-card">
        <p class="eyebrow">Learn to Stay</p>
        <h1>${message}</h1>
        <p class="lede">Only your account can read your journal.</p>
      </div>
    </section>
  `;
}

async function refreshToday() {
  [todayEntry, todaySessions] = await Promise.all([
    getEntryForDate(profile.id, todayKey()).then(
      (entry) => entry || emptyEntry(todayKey())
    ),
    listSessionsForDate(profile.id, todayKey()),
  ]);
}

async function paint() {
  routineCtl?.destroy?.();
  routineCtl = null;

  if (screen === "auth" || !profile) {
    screen = "auth";
    renderAuth(app, {
      onAuthed: async () => {
        showBoot("Welcome back…");
        await refreshSession();
        screen = "today";
        await paint();
      },
    });
    return;
  }

  if (screen === "journal") {
    renderJournal(app, {
      profile,
      onBackToday: async () => {
        await refreshToday();
        screen = "today";
        await paint();
      },
    });
    return;
  }

  if (screen === "progress") {
    renderProgress(app, { profile, settings });
    return;
  }

  if (screen === "settings") {
    renderSettings(app, {
      profile,
      settings,
      onSettingsChange: (next) => {
        settings = next;
      },
      onSignOut: async () => {
        showBoot("Signing out…");
        await supabase.auth.signOut();
        profile = null;
        todayEntry = null;
        screen = "auth";
        await paint();
      },
    });
    return;
  }

  routineCtl = renderRoutine(app, {
    profile,
    settings,
    entry: todayEntry,
    sessions: todaySessions,
    onEntryChange: (entry) => {
      todayEntry = entry;
    },
    onOpenJournal: () => {
      screen = "journal";
      paint();
    },
  });
}

app.addEventListener("click", async (event) => {
  const btn = event.target.closest("[data-nav]");
  if (!btn || !profile) return;
  const target = btn.getAttribute("data-nav");
  if (target === screen) return;

  if (target === "today") await refreshToday();
  screen = target;
  await paint();
});

supabase.auth.onAuthStateChange(async (event) => {
  if (event === "SIGNED_OUT" && screen !== "auth") {
    profile = null;
    todayEntry = null;
    screen = "auth";
    await paint();
  }
});

showBoot();
refreshSession()
  .then(paint)
  .catch((err) => {
    console.error(err);
    app.innerHTML = `
      <section class="auth-shell">
        <div class="auth-card">
          <p class="eyebrow">Connection issue</p>
          <h1>Couldn’t open your practice</h1>
          <p class="lede">${err.message || "Please refresh and try again."}</p>
          <button class="btn btn-primary" type="button" id="retry-btn">Try again</button>
        </div>
      </section>
    `;
    document.getElementById("retry-btn")?.addEventListener("click", () => {
      location.reload();
    });
  });
