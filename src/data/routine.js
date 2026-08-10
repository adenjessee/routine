/**
 * Clarified practice steps. Each step asks what to do and why it matters.
 * Steps with `minSeconds` require real recorded timer time before they can
 * be completed — the timer is the mirror, not a decoration.
 */

export const STEPS = [
  {
    id: "morning-phone",
    number: 1,
    phase: "Morning — start slow",
    title: "Begin without your phone",
    ask: "Can you leave your phone out of reach for 30 minutes?",
    why: "This is often the hardest practice of the day — the phone is the cue itself. Protecting the first stretch trains starting by choice, not by automatic reach.",
    how: [
      "Put the phone somewhere you can’t casually grab it (another room, a drawer, a bag across the house).",
      "Start the timer, then leave this app. Come back when it finishes — or if you open it early, notice the urge and put it back.",
      "You don’t have to stay offline all morning. You only need one honest protected stretch.",
    ],
    softQuote: "If I open this app before the timer ends, I notice the urge — then I put the phone back.",
    minSeconds: 1800,
    timerPresets: [30, 45, 60],
    phoneAway: true,
    allowPhoto: true,
    photoPrompt: "Optional: photo of where you put the phone (proof it’s away from you).",
    confirmations: [
      {
        key: "phoneStayedAway",
        label: "I kept the phone out of reach for this stretch (or returned it when I noticed the urge)",
      },
    ],
    completeLabel: "Phone-free stretch complete",
  },
  {
    id: "pilates",
    number: 2,
    phase: "Morning — start slow",
    title: "Pilates — 10–20 minutes",
    ask: "Can you stay with your same saved Pilates program until it ends?",
    why: "Repeating one familiar routine — not hunting a new video — is the mastery practice. Novelty is often a hidden form of switching.",
    how: [
      "Open your saved program (set once in Settings) and stay with that same video.",
      "Move slowly. Breathe. Notice your body.",
      "If you want to stop, switch videos, or check your phone: notice the urge, then return.",
    ],
    minSeconds: 600,
    timerPresets: [10, 15, 20, 30],
    allowPhoto: true,
    photoPrompt: "Optional: snap your mat or setup as proof you showed up.",
    confirmations: [
      {
        key: "stayedWithRoutine",
        label: "I stayed with one routine until it ended",
      },
      {
        key: "usedLockedProgram",
        label: "I did my saved Pilates program — not a new random video",
      },
    ],
    completeLabel: "Pilates complete",
  },
  {
    id: "single-task",
    number: 3,
    phase: "Attention training — one thing",
    title: "One single-task session",
    ask: "What is the one thing you will stay with?",
    why: "These are attention reps: notice the urge to switch, then choose to return. The recorded minutes show you what really happened.",
    how: [
      "Pick only one activity below, then start a timer.",
      "When the urge to check your phone, switch tasks, or walk away appears, say: “I noticed the urge. I can choose later.”",
      "Then come back to the one thing.",
    ],
    softQuote: "I noticed the urge. I can choose later.",
    minSeconds: 300,
    timerPresets: [5, 10, 15, 20, 30, 45],
    allowPhoto: true,
    photoPrompt: "Optional: a photo of what you worked on today.",
    field: {
      kind: "choice",
      key: "activity",
      label: "Today’s one thing",
      hint: "Choose the activity you will protect from switching.",
      allowOther: true,
      otherKey: "activityOther",
      otherPlaceholder: "e.g. journal, stretch, organize desk",
      options: [
        { id: "read", label: "Read" },
        { id: "study", label: "Study / work" },
        { id: "draw", label: "Draw / create" },
        { id: "clean", label: "Clean" },
        { id: "cook", label: "Cook" },
        { id: "skill", label: "Practice a skill" },
      ],
    },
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
    ask: "Can you walk without needing entertainment?",
    why: "Boredom is information, not an emergency. Walking teaches your nervous system that quiet is safe.",
    how: [
      "Start a timer, pocket the phone, and walk. The time counts even with the screen off.",
      "Let attention rest on simple signals: feet, breath, sound, temperature, surroundings.",
    ],
    cues: [
      "Feet on the ground",
      "Breathing",
      "Sounds around me",
      "Temperature",
      "What I see",
      "How my body feels",
    ],
    minSeconds: 1200,
    timerPresets: [20, 30, 45, 60],
    allowPhoto: true,
    photoPrompt: "Optional: one photo of something you noticed on the walk.",
    completeLabel: "Walk complete",
  },
  {
    id: "phone-free",
    number: 5,
    phase: "Phone practice",
    title: "One phone-free period",
    ask: "When will you practice being phone-free today?",
    why: "The goal is not punishment. It’s creating a pause so you can choose instead of react.",
    how: [
      "When you reach for your phone automatically: Stop → Notice → Wait 10 seconds → Choose.",
      "If you still want it after 10 seconds, you may use it — with awareness.",
    ],
    timerPresets: [],
    pauseTimer: { label: "10 second pause", seconds: 10 },
    field: {
      kind: "choice",
      key: "phoneFreeWhen",
      label: "I practiced phone-free",
      hint: "Pick the moment you protected from automatic phone use.",
      allowOther: true,
      otherKey: "phoneFreeOther",
      otherPlaceholder: "e.g. first coffee, commute, lunch",
      options: [
        { id: "meal", label: "During a meal" },
        { id: "conversation", label: "During a conversation" },
        { id: "pilates", label: "During Pilates" },
        { id: "walk", label: "During my walk" },
        { id: "bed", label: "Before bed" },
      ],
    },
    completeLabel: "I practiced choice",
  },
  {
    id: "relationship",
    number: 6,
    phase: "Relationship practice",
    title: "Stay with someone",
    ask: "In one conversation, can you stay present even when your mind wants to leave?",
    why: "Relationships are where attention matters most. Staying is a kindness to them and to you.",
    how: [
      "Put the phone away.",
      "Let the other person finish.",
      "Notice the urge to interrupt or leave.",
      "Take one breath. Come back.",
      "You don’t need perfect stillness or forced eye contact.",
    ],
    softQuote: "I can stay present even when my brain wants something else.",
    completeLabel: "I practiced staying with someone",
  },
  {
    id: "evening",
    number: 7,
    phase: "Evening — honest check-in",
    title: "Evening reflection",
    ask: "Looking back honestly: what worked, what pulled you away, and why?",
    why: "Naming what went right teaches you to repeat it. Naming what pulled you away — without shame — takes away its power. Detail is what makes this work.",
    how: [
      "Answer each prompt in full sentences — the word minimums are there because detail is where the insight lives.",
      "Tip: tap the microphone on your phone keyboard and speak your answers. Talking often surfaces more than typing.",
    ],
    field: {
      kind: "checks",
      key: "lookingFor",
      label: "When I switched, I was usually looking for…",
      hint: "This shows what your attention was seeking. Check all that fit.",
      allowOther: true,
      otherKey: "lookingForOther",
      otherPlaceholder: "e.g. reassurance, news, a hit of novelty",
      items: [
        { id: "stimulation", label: "Stimulation" },
        { id: "relief", label: "Relief from boredom" },
        { id: "escape", label: "Escape from discomfort" },
        { id: "interesting", label: "Something interesting" },
        { id: "phone", label: "My phone" },
      ],
    },
    completeLabel: "Save today’s check-in",
  },
];

/**
 * Evening prompts, split clearly into what went WELL vs what went WRONG,
 * each asking for the why. `minWords` keeps answers honest and useful.
 */
export const EVENING_TEXT_FIELDS = [
  {
    key: "stayedWhere",
    tone: "good",
    label: "What went well — where did I stay?",
    hint: "Describe a moment you stayed or returned, and why you think it worked. Be specific: what were you doing, what helped?",
    minWords: 12,
  },
  {
    key: "switchedWhere",
    tone: "hard",
    label: "What went wrong — what pulled me away?",
    hint: "No shame, just detective work: what was the moment, what was the urge, and why do you think it won?",
    minWords: 12,
  },
  {
    key: "proudOf",
    tone: "good",
    label: "One thing I’m proud of today",
    hint: "Small counts. A return counts. A pause counts.",
    minWords: 6,
  },
  {
    key: "tomorrowPlan",
    tone: "plan",
    label: "One small adjustment for tomorrow",
    hint: "Make it an if-then plan: “If X happens, I will Y.” Concrete plans beat willpower.",
    minWords: 6,
  },
];

/** Default timer preset (minutes) shown for steps without their own list. */
export const GLOBAL_TIMER_PRESETS = [5, 10, 15, 20, 30, 45, 60];
