import { EVENING_TEXT_FIELDS } from "../data/routine.js";

/**
 * Answer keys that belong to a step and may be cleared on "redo".
 * Keys listed in KEEP are never cleared — they are honest history
 * (urges noticed, redos counted), not form mistakes.
 */
const STEP_CLEAR_KEYS = {
  "morning-phone": ["phoneAwayReady", "phoneStayedAway"],
  pilates: [
    "stayedWithRoutine",
    "usedLockedProgram",
    "pilatesProgramKey",
    "pilatesProgramName",
  ],
  "single-task": ["activity", "activityOther", "finishedSession"],
  walk: [],
  "phone-free": ["phoneFreeWhen", "phoneFreeOther"],
  relationship: [],
  evening: [
    ...EVENING_TEXT_FIELDS.map((f) => f.key),
    "lookingFor",
    "lookingForOther",
  ],
};

/** Never wiped by redo or soft day-reset — these are the mirror. */
export const PERSIST_ALWAYS_KEYS = [
  "phoneAwayCheckbacks",
  "stepRedos",
  "stepRedoLog",
];

export function clearableKeysForStep(stepId) {
  return STEP_CLEAR_KEYS[stepId] || [];
}

/**
 * Undo a completed step so she can redo it.
 * Keeps: timer sessions (DB), photos, urge checkbacks, redo history.
 * Clears: that step's checkmarks and editable answers only.
 */
export function redoStepState(state, stepId) {
  const nextCompleted = { ...state.completed };
  delete nextCompleted[stepId];

  const nextAnswers = { ...state.answers };
  for (const key of clearableKeysForStep(stepId)) {
    delete nextAnswers[key];
  }

  const redos = { ...(nextAnswers.stepRedos || {}) };
  redos[stepId] = (redos[stepId] || 0) + 1;
  nextAnswers.stepRedos = redos;

  const log = Array.isArray(nextAnswers.stepRedoLog)
    ? [...nextAnswers.stepRedoLog]
    : [];
  log.push({ stepId, at: new Date().toISOString() });
  nextAnswers.stepRedoLog = log.slice(-50);

  return {
    ...state,
    completed: nextCompleted,
    answers: nextAnswers,
  };
}

/**
 * Soft day reset: uncheck steps and clear editable answers, but keep
 * the honest mirror (timers in DB, checkbacks, redos, photos, notes option).
 */
export function softResetDayState(state, { keepNotes = true, keepPhotos = true } = {}) {
  const nextAnswers = {};
  for (const key of PERSIST_ALWAYS_KEYS) {
    if (state.answers?.[key] != null) nextAnswers[key] = state.answers[key];
  }

  return {
    ...state,
    started: true,
    completed: {},
    answers: nextAnswers,
    journal_notes: keepNotes ? state.journal_notes || "" : "",
    photos: keepPhotos ? [...(state.photos || [])] : [],
  };
}

export function redoCountForDay(answers = {}) {
  const redos = answers.stepRedos || {};
  return Object.values(redos).reduce((sum, n) => sum + (Number(n) || 0), 0);
}
