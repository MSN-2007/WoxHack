// One entry per feature. Each one appears where it is used (its `place`), not in a long menu,
// and the search box (Ctrl+K) finds all of them.
// "live" only when it works end to end; anything not working at the freeze goes back to "roadmap".

export type ModuleStatus = "live" | "in-build" | "roadmap";

/** Where a feature shows up in the app. */
export type Place = "home" | "tests" | "test-setup" | "test-tab" | "bug" | "settings" | "event";

export type Module = {
  id: string;
  name: string;
  place: Place;
  status: ModuleStatus;
  href?: string;
  blurb: string;
  details?: string[];
};

export const PLACE_LABEL: Record<Place, string> = {
  home: "Home",
  tests: "Tests",
  "test-setup": "Test my app › Also check",
  "test-tab": "Inside every test",
  bug: "On every bug",
  settings: "Settings",
  event: "Hackathon demo",
};

export const modules: Module[] = [
  { id: "home", name: "Home", place: "home", status: "live", href: "/app",
    blurb: "Your app's score, the most serious bugs and recent tests at a glance." },
  { id: "new-test", name: "Test my app", place: "test-setup", status: "live", href: "/app/missions/new",
    blurb: "Paste a link, pick what to test and which AI testers to send in." },
  { id: "tests", name: "All tests", place: "tests", status: "live", href: "/app/tests",
    blurb: "Every test you've run, newest first." },
  { id: "live", name: "Live view", place: "test-tab", status: "live", href: "/app/missions/latest",
    blurb: "Watch the AI test your app: what it sees, what it's doing and every bug as it's proven." },
  { id: "map", name: "App map", place: "test-tab", status: "live", href: "/app/missions/latest/map",
    blurb: "Every page, form and hidden request the AI found, coloured by what broke." },
  { id: "bugs", name: "Bugs found", place: "test-tab", status: "live", href: "/app/bugs",
    blurb: "Each bug broke twice in a fresh browser, with steps, a screenshot, the ₹ cost and a fix." },
  { id: "ship", name: "Ship check", place: "test-tab", status: "live", href: "/app/missions/latest/ship",
    blurb: "One score and a plain answer: is it safe to release?" },

  { id: "bug-reels", name: "Bug reels", place: "bug", status: "live",
    blurb: "Every bug as a 10-second captioned video from the real replay." },

  { id: "prompt-forensics", name: "Why did my AI write this?", place: "bug", status: "live",
    blurb: "Finds the AI prompt that wrote the buggy code and what it left out.",
    details: ["Reads your AI coding tool's session history on your laptop only", "Shows the original prompt, what it was missing, and a better prompt", "Labelled exact match, likely, or from git history"] },
  { id: "vaccinate", name: "Vaccinate my AI", place: "bug", status: "live",
    blurb: "Adds one lasting rule to your AI's instructions so it doesn't write that bug again.",
    details: ["Shows the exact line before writing anything", "Only writes after you click Add rule", "One short rule per kind of bug"] },

  { id: "promise-checker", name: "Promise check", place: "test-setup", status: "live",
    blurb: "Tests the promises written on your own pages, like 'Free delivery above ₹999'." },
  { id: "device-lab", name: "Phones and tablets", place: "test-setup", status: "live",
    blurb: "Opens every page at phone and tablet sizes with touch and looks for layout problems." },
  { id: "network-lab", name: "Slow or no internet", place: "test-setup", status: "live",
    blurb: "Loads pages on a slow mobile connection, then clicks while offline." },
  { id: "accessibility-lab", name: "Accessibility", place: "test-setup", status: "live",
    blurb: "Labels, button names, image descriptions, contrast and keyboard access." },
  { id: "performance-lab", name: "Speed", place: "test-setup", status: "live",
    blurb: "How long each page and request takes, slowest first." },
  { id: "login-testing", name: "Test behind a login", place: "test-setup", status: "live", href: "/app/missions/new",
    blurb: "Give a test account; the AI signs in once and tests the pages only signed-in users see. Never saved." },
  { id: "security-lab", name: "Security basics", place: "test-setup", status: "live",
    blurb: "Safe cookie settings and protective headers. Read-only." },
  { id: "visual-lab", name: "Looks and layout", place: "test-setup", status: "roadmap",
    blurb: "Spots pages whose layout changed or broke since the last test." },
  { id: "ai-agent-lab", name: "AI chatbot check", place: "test-setup", status: "roadmap",
    blurb: "Tests chatbots and other AI features inside your app." },

  { id: "github-checks", name: "GitHub checks", place: "settings", status: "roadmap",
    blurb: "Tests every pull request and comments the result." },
  { id: "integrations", name: "Send bugs to Jira, Linear or Slack", place: "settings", status: "roadmap",
    blurb: "One click sends a bug, with its steps and screenshot, to your team's tool." },
  { id: "quality-memory", name: "Bug memory", place: "settings", status: "roadmap",
    blurb: "Remembers past bugs and re-checks them before every release." },
  { id: "team", name: "Team and sign-in", place: "settings", status: "roadmap",
    blurb: "Organisations, roles, sign-in and an activity log." },

  { id: "duel", name: "Human vs AI duel", place: "event", status: "live", href: "/app/duel",
    blurb: "Judges attack the demo shop from their phones while the AI does the same." },
];

export const moduleHref = (m: Module) => m.href ?? `/app/modules/${m.id}`;
export const byPlace = (p: Place) => modules.filter((m) => m.place === p);
export const moduleById = (id: string) => modules.find((m) => m.id === id);
