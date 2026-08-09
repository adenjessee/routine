/** Mochi the bunny — the app's gentle mascot. Pure inline SVG. */

export function bunnySvg(size = 96, mood = "happy") {
  const mouth =
    mood === "cheer"
      ? `<path d="M46 62 Q50 67 54 62" stroke="#8a5a5f" stroke-width="1.8" fill="none" stroke-linecap="round"/>`
      : `<path d="M47 62 Q50 64.5 53 62" stroke="#8a5a5f" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
  const eyes =
    mood === "cheer"
      ? `<path d="M40 52 Q43 49 46 52" stroke="#3a2f32" stroke-width="2.2" fill="none" stroke-linecap="round"/>
         <path d="M54 52 Q57 49 60 52" stroke="#3a2f32" stroke-width="2.2" fill="none" stroke-linecap="round"/>`
      : `<circle cx="43" cy="52" r="2.4" fill="#3a2f32"/>
         <circle cx="57" cy="52" r="2.4" fill="#3a2f32"/>`;
  return `
  <svg width="${size}" height="${size}" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <ellipse cx="50" cy="90" rx="26" ry="5" fill="rgba(90,55,65,0.10)"/>
    <path d="M38 34 C34 12 42 8 44 22 C45 29 45 33 45 36" fill="#fdf3f1" stroke="#eecdc9" stroke-width="2"/>
    <path d="M62 34 C66 12 58 8 56 22 C55 29 55 33 55 36" fill="#fdf3f1" stroke="#eecdc9" stroke-width="2"/>
    <path d="M40 31 C38 18 42 15 43 24 C43.6 29 44 32 44 34" fill="#f3d4d0"/>
    <path d="M60 31 C62 18 58 15 57 24 C56.4 29 56 32 56 34" fill="#f3d4d0"/>
    <ellipse cx="50" cy="58" rx="24" ry="22" fill="#fdf3f1" stroke="#eecdc9" stroke-width="2"/>
    <ellipse cx="38" cy="59" rx="4.5" ry="3" fill="#f6c6c9" opacity="0.8"/>
    <ellipse cx="62" cy="59" rx="4.5" ry="3" fill="#f6c6c9" opacity="0.8"/>
    ${eyes}
    <path d="M48.5 57.5 Q50 59 51.5 57.5 Q50 56 48.5 57.5" fill="#d88993"/>
    ${mouth}
    <ellipse cx="50" cy="84" rx="16" ry="9" fill="#fdf3f1" stroke="#eecdc9" stroke-width="2"/>
    <circle cx="64" cy="84" r="5" fill="#f3d4d0"/>
  </svg>`;
}

const STEP_MESSAGES = [
  "You stayed. That’s the whole practice.",
  "One more return in the bank.",
  "Mochi noticed — you came back.",
  "Small rep, real progress.",
  "That counted. Every return counts.",
];

const DAY_MESSAGE = "A full day of returns. Mochi is proud of you.";

/**
 * Show a soft celebration overlay. Removes itself.
 * @param {'step' | 'day'} kind
 */
export function celebrate(kind = "step") {
  const message =
    kind === "day"
      ? DAY_MESSAGE
      : STEP_MESSAGES[Math.floor(Math.random() * STEP_MESSAGES.length)];

  const overlay = document.createElement("div");
  overlay.className = "celebrate-overlay";
  overlay.innerHTML = `
    <div class="celebrate-card">
      <div class="celebrate-bunny">${bunnySvg(110, "cheer")}</div>
      <p class="celebrate-text">${message}</p>
    </div>
  `;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add("is-in"));
  const ms = kind === "day" ? 2600 : 1700;
  setTimeout(() => {
    overlay.classList.remove("is-in");
    setTimeout(() => overlay.remove(), 350);
  }, ms);
}
