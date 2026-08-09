import { el, escapeHtml } from "../lib/dom.js";
import { supabase, usernameToEmail } from "../lib/supabase.js";

function normalizeUsername(value) {
  return value.trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
}

export function renderAuth(root, { onAuthed }) {
  let mode = "signin";
  let busy = false;
  let error = "";

  function paint() {
    root.replaceChildren(
      el(`
        <section class="auth-shell">
          <div class="auth-card">
            <p class="eyebrow">Private practice</p>
            <h1>Learn to Stay</h1>
            <p class="lede">
              Your routine and journal sync to your profile — only you can see them.
            </p>

            <div class="segmented" role="tablist" aria-label="Account">
              <button type="button" class="seg-btn ${
                mode === "signin" ? "is-active" : ""
              }" data-mode="signin">Sign in</button>
              <button type="button" class="seg-btn ${
                mode === "signup" ? "is-active" : ""
              }" data-mode="signup">Sign up</button>
            </div>

            <form class="auth-form" id="auth-form" novalidate>
              ${
                mode === "signup"
                  ? `<div class="field">
                      <label for="display-name">Display name</label>
                      <input id="display-name" name="displayName" autocomplete="nickname" placeholder="How should we greet you?" maxlength="40" />
                    </div>`
                  : ""
              }
              <div class="field">
                <label for="username">Username</label>
                <input id="username" name="username" autocomplete="username" required minlength="3" maxlength="24" placeholder="e.g. aden" />
                <p class="field-hint">Letters, numbers, underscore. 3–24 characters.</p>
              </div>
              <div class="field">
                <label for="password">Password</label>
                <input id="password" name="password" type="password" autocomplete="${
                  mode === "signin" ? "current-password" : "new-password"
                }" required minlength="6" placeholder="At least 6 characters" />
              </div>
              ${
                error
                  ? `<p class="form-error" role="alert">${escapeHtml(error)}</p>`
                  : ""
              }
              <button class="btn btn-primary" type="submit" ${
                busy ? "disabled" : ""
              }>
                ${
                  busy
                    ? "Please wait…"
                    : mode === "signin"
                      ? "Sign in"
                      : "Create my profile"
                }
              </button>
            </form>

            <p class="auth-footnote">
              Data is protected with account login and database rules so other people cannot read your journal.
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

    root.querySelector("#auth-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      if (busy) return;

      const form = new FormData(event.currentTarget);
      const username = normalizeUsername(String(form.get("username") || ""));
      const password = String(form.get("password") || "");
      const displayName = String(form.get("displayName") || "").trim();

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

      try {
        const email = usernameToEmail(username);

        if (mode === "signin") {
          const { error: signInError } = await supabase.auth.signInWithPassword({
            email,
            password,
          });
          if (signInError) throw signInError;
        } else {
          const { data, error: signUpError } = await supabase.auth.signUp({
            email,
            password,
            options: {
              data: {
                username,
                display_name: displayName || username,
              },
            },
          });
          if (signUpError) throw signUpError;
          if (!data.session) {
            // Autoconfirm should create a session; if not, sign in immediately.
            const { error: followUpError } = await supabase.auth.signInWithPassword({
              email,
              password,
            });
            if (followUpError) throw followUpError;
          }
        }

        onAuthed();
      } catch (err) {
        const message = err?.message || "Something went wrong.";
        if (/already registered|already been registered/i.test(message)) {
          error = "That username is taken. Try signing in instead.";
        } else if (/invalid login/i.test(message)) {
          error = "Username or password didn’t match.";
        } else {
          error = message;
        }
        busy = false;
        paint();
      }
    });
  }

  paint();
}
