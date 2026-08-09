/** @typedef {'choice' | 'text' | 'checks' | 'none'} FieldKind */

/**
 * @typedef {Object} Step
 * @property {string} id
 * @property {number} number
 * @property {string} phase
 * @property {string} title
 * @property {string[]} paragraphs
 * @property {string[]} [cues]
 * @property {string} [softQuote]
 * @property {string[]} [softNotes]
 * @property {{label: string, href: string}[]} [links]
 * @property {{id: string, label: string, seconds: number}[]} [timers]
 * @property {{kind: FieldKind, key?: string, label?: string, options?: {id: string, label: string}[], allowOther?: boolean, otherKey?: string, items?: {id: string, label: string}[]}} [field]
 * @property {{key: string, label: string}[]} [confirmations]
 * @property {string} completeLabel
 */

/** @type {Step[]} */
export const STEPS = [
  {
    id: "morning-phone",
    number: 1,
    phase: "Morning — start slow",
    title: "No phone for the first 30 minutes",
    paragraphs: [
      "Put the phone somewhere away from your body.",
      "You don’t have to resist it all morning. You only need to practice starting your day without immediately seeking stimulation.",
    ],
    completeLabel: "I started without my phone",
  },
  {
    id: "pilates",
    number: 2,
    phase: "Morning — start slow",
    title: "Pilates — 10–20 minutes",
    paragraphs: [
      "Use the same Pilates program or instructor each day.",
      "Move slowly. Breathe. Notice your body. If you want to stop or check your phone, notice the urge — then return to the exercise and finish the routine.",
    ],
    links: [
      {
        label: "Open YouTube Pilates",
        href: "https://www.youtube.com/results?search_query=pilates+10+minutes+beginner",
      },
    ],
    timers: [{ id: "pilates-10", label: "10 min timer", seconds: 600 }],
    confirmations: [
      {
        key: "stayedWithRoutine",
        label: "I stayed with one routine until it ended",
      },
    ],
    completeLabel: "Pilates complete",
  },
  {
    id: "single-task",
    number: 3,
    phase: "Attention training — one thing",
    title: "One single-task session",
    paragraphs: [
      "Start with 5–10 minutes. One thing only.",
      "If you suddenly want to check your phone, change activities, look something up, start another task, talk about something unrelated, or walk away — you don’t have to fight the feeling.",
    ],
    softQuote: "I noticed the urge. I can choose later.",
    softNotes: ["Then return."],
    field: {
      kind: "choice",
      key: "activity",
      label: "Choose one",
      allowOther: true,
      otherKey: "activityOther",
      options: [
        { id: "read", label: "Read" },
        { id: "study", label: "Study / work" },
        { id: "draw", label: "Draw / create" },
        { id: "clean", label: "Clean" },
        { id: "cook", label: "Cook" },
        { id: "skill", label: "Practice a skill" },
      ],
    },
    timers: [
      { id: "focus-5", label: "5 min", seconds: 300 },
      { id: "focus-10", label: "10 min", seconds: 600 },
    ],
    confirmations: [
      { key: "finishedSession", label: "I finished my session" },
    ],
    completeLabel: "Session complete",
  },
  {
    id: "walk",
    number: 4,
    phase: "Body + brain",
    title: "Walk — 20–45 minutes",
    paragraphs: [
      "Preferably without scrolling. You don’t need to entertain yourself. Boredom is not an emergency.",
    ],
    cues: [
      "My feet",
      "My breathing",
      "Sounds",
      "Temperature",
      "Surroundings",
      "How my body feels",
    ],
    timers: [{ id: "walk-20", label: "20 min timer", seconds: 1200 }],
    completeLabel: "Walk complete",
  },
  {
    id: "phone-free",
    number: 5,
    phase: "Phone practice",
    title: "Have at least one phone-free period",
    paragraphs: [
      "When you reach for your phone automatically: Stop → Notice → Wait 10 seconds → Choose.",
      "If you still want it after 10 seconds, you can choose to use it. The goal is choice, not punishment.",
    ],
    field: {
      kind: "choice",
      key: "phoneFreeWhen",
      label: "I kept my phone away",
      allowOther: true,
      otherKey: "phoneFreeOther",
      options: [
        { id: "meal", label: "During a meal" },
        { id: "conversation", label: "During a conversation" },
        { id: "pilates", label: "During Pilates" },
        { id: "walk", label: "During my walk" },
        { id: "bed", label: "Before bed" },
      ],
    },
    timers: [{ id: "wait-10", label: "10 second pause", seconds: 10 }],
    completeLabel: "I practiced choice",
  },
  {
    id: "relationship",
    number: 6,
    phase: "Relationship practice",
    title: "Practice staying with someone",
    paragraphs: [
      "During one conversation today: put the phone away, let the other person finish, notice when you want to interrupt or leave, take one breath, and come back.",
      "You don’t have to be perfectly still. You don’t have to force eye contact.",
    ],
    softQuote:
      "I can stay present even when my brain wants something else.",
    completeLabel: "I practiced staying with someone",
  },
  {
    id: "evening",
    number: 7,
    phase: "Evening — 2 minute check-in",
    title: "Ask myself",
    paragraphs: [
      "Where did I stay today?",
      "Where did I switch automatically?",
      "What was I looking for when I switched?",
    ],
    field: {
      kind: "checks",
      key: "lookingFor",
      label: "I was looking for",
      allowOther: true,
      otherKey: "lookingForOther",
      items: [
        { id: "stimulation", label: "Stimulation" },
        { id: "relief", label: "Relief from boredom" },
        { id: "escape", label: "Escape from discomfort" },
        { id: "interesting", label: "Something interesting" },
        { id: "phone", label: "My phone" },
      ],
    },
    confirmations: [],
    completeLabel: "Check-in complete",
  },
];

export const EVENING_TEXT_FIELDS = [
  { key: "stayedWhere", label: "Where did I stay today?" },
  { key: "switchedWhere", label: "Where did I switch automatically?" },
  { key: "proudOf", label: "One thing I’m proud of today" },
];
