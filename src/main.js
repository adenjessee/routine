import "./styles.css";
import { supabase } from "./lib/supabase.js";
import { todayKey } from "./lib/dates.js";
import { emptyEntry, getEntryForDate, getProfile } from "./lib/entries.js";
import { renderAuth } from "./views/auth.js";
import { renderRoutine } from "./views/routine.js";
import { renderJournal } from "./views/journal.js";

const app = document.getElementById("app");

/** @type {'auth' | 'today' | 'journal'} */
let screen = "auth";
let profile = null;
let todayEntry = null;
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

  todayEntry =
    (await getEntryForDate(profile.id, todayKey())) || emptyEntry(todayKey());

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

async function paint() {
  routineCtl?.destroy?.();
  routineCtl = null;

  if (screen === "auth") {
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

  if (!profile) {
    screen = "auth";
    await paint();
    return;
  }

  if (screen === "journal") {
    renderJournal(app, {
      profile,
      onBackToday: async () => {
        todayEntry =
          (await getEntryForDate(profile.id, todayKey())) || emptyEntry(todayKey());
        screen = "today";
        await paint();
      },
    });
  } else {
    routineCtl = renderRoutine(app, {
      profile,
      entry: todayEntry,
      onEntryChange: (entry) => {
        todayEntry = entry;
      },
      onOpenJournal: () => {
        screen = "journal";
        paint();
      },
    });
  }
}

app.addEventListener("click", async (event) => {
  const btn = event.target.closest("[data-nav]");
  if (!btn) return;
  const action = btn.getAttribute("data-nav");

  if (action === "signout") {
    showBoot("Signing out…");
    await supabase.auth.signOut();
    profile = null;
    todayEntry = null;
    screen = "auth";
    await paint();
    return;
  }

  if (action === "today") {
    todayEntry =
      (await getEntryForDate(profile.id, todayKey())) || emptyEntry(todayKey());
    screen = "today";
    await paint();
    return;
  }

  if (action === "journal") {
    screen = "journal";
    await paint();
  }
});

supabase.auth.onAuthStateChange(async (event) => {
  if (event === "SIGNED_OUT") {
    profile = null;
    todayEntry = null;
    screen = "auth";
    await paint();
  }
});

showBoot();
refreshSession()
  .then(paint)
  .catch(async (err) => {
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
