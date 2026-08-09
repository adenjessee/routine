import { el, escapeHtml } from "../lib/dom.js";
import { supabase, usernameToEmail } from "../lib/supabase.js";
import { submitAccessRequest } from "../lib/access.js";
import { bunnySvg } from "../lib/bunny.js";

function normalizeUsername(value) {
  return value.trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
}

export function renderAuth(root, { onAuthed }) {
  let mode = "signin";
  let busy = false;
  let error = "";
  let requestSent = false;

  function paint() {
    root.replaceChildren(
      el(`
        <section class="auth-shell">
          <div class="auth-card">
            <div class="auth-bunny">${bunnySvg(84)}</div>
            <p class="eyebrow">Private practice</p>
            <h1>Learn to Stay</h1>
            <p class="lede">
              A gentle daily practice for training attention — one thing at a
              time, with honest timers and a private journal only you can see.
            </p>

            <div class="segmented" role="tablist" aria-label="Account">
              <button type="button" class="seg-btn ${
                mode === "signin" ? "is-active" : ""
              }" data-mode="signin">Sign in</button>
              <button type="button" class="seg-btn ${
                mode === "request" ? "is-active" : ""
              }" data-mode="request">Request access</button>
            </div>

            ${mode === "signin" ? signinForm() : requestForm()}

            <p class="auth-footnote">
              Your entries are protected by account login and database rules —
              nobody else can read your journal.
            </p>
          </div>
        </section>
      `)
    );

    root.querySelectorAll("[data-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        mode = btn.getAttribute("data-mode");
        error = "";
        paint();
      });
    });

    if (mode === "signin") bindSignin();
    else bindRequest();
  }

  function signinForm() {
    return `
      <form class="auth-form" id="auth-form" novalidate>
        <div class="field">
          <label for="username">Username</label>
          <input id="username" name="username" autocomplete="username" required minlength="3" maxlength="24" placeholder="Your username" />
        </div>
        <div class="field">
          <label for="password">Password</label>
          <input id="password" name="password" type="password" autocomplete="current-password" required minlength="6" placeholder="Your password" />
        </div>
        ${error ? `<p class="form-error" role="alert">${escapeHtml(error)}</p>` : ""}
        <button class="btn btn-primary" type="submit" ${busy ? "disabled" : ""}>
          ${busy ? "Please wait…" : "Sign in"}
        </button>
      </form>`;
  }

  function requestForm() {
    if (requestSent) {
      return `
        <div class="soft-box request-sent">
          <p class="quote">Request sent.</p>
          <p>Thank you — your note is on its way. If it’s a fit, you’ll hear
          back at the contact you gave with your login details.</p>
        </div>`;
    }
    return `
      <form class="auth-form" id="request-form" novalidate>
        <p class="field-hint request-intro">
          This practice is invite-based. Tell us a little about yourself and
          why you’d like to train staying — a real person reads every note.
        </p>
        <div class="field">
          <label for="req-name">Your name</label>
          <input id="req-name" name="name" required maxlength="80" placeholder="First name is fine" />
        </div>
        <div class="field">
          <label for="req-contact">Email or phone</label>
          <input id="req-contact" name="contact" required maxlength="160" placeholder="So we can send your login" />
        </div>
        <div class="field">
          <label for="req-reason">Why do you want access?</label>
          <p class="field-hint">What are you hoping to change about how your attention works? A few honest sentences.</p>
          <textarea id="req-reason" name="reason" required minlength="10" maxlength="1000" placeholder="I keep switching tasks and…"></textarea>
        </div>
        ${error ? `<p class="form-error" role="alert">${escapeHtml(error)}</p>` : ""}
        <button class="btn btn-primary" type="submit" ${busy ? "disabled" : ""}>
          ${busy ? "Sending…" : "Send request"}
        </button>
      </form>`;
  }

  function bindSignin() {
    root.querySelector("#auth-form")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (busy) return;
      const form = new FormData(event.currentTarget);
      const username = normalizeUsername(String(form.get("username") || ""));
      const password = String(form.get("password") || "");

      if (username.length < 3) {
        error = "Username needs at least 3 characters.";
        paint();
        return;
      }
      if (password.length < 6) {
        error = "Password needs at least 6 characters.";
        paint();
        return;
      }

      busy = true;
      error = "";
      paint();

      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: usernameToEmail(username),
        password,
      });

      if (signInError) {
        error = /invalid login/i.test(signInError.message)
          ? "Username or password didn’t match."
          : signInError.message;
        busy = false;
        paint();
        return;
      }
      onAuthed();
    });
  }

  function bindRequest() {
    root.querySelector("#request-form")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (busy) return;
      const form = new FormData(event.currentTarget);
      const name = String(form.get("name") || "").trim();
      const contact = String(form.get("contact") || "").trim();
      const reason = String(form.get("reason") || "").trim();

      if (!name || contact.length < 3 || reason.length < 10) {
        error = "Please fill in all three fields — the reason needs at least a sentence.";
        paint();
        return;
      }

      busy = true;
      error = "";
      paint();

      try {
        await submitAccessRequest({ name, contact, reason });
        requestSent = true;
      } catch (err) {
        error = err.message || "Could not send the request. Please try again.";
      }
      busy = false;
      paint();
    });
  }

  paint();
}
