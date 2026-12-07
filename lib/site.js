export const GITHUB_URL = "https://github.com/racino/insightomat";
export const COMPANY = { name: "CustomerHero.com", url: "https://www.customerhero.com" };

export const CLAIM = "AI-first Voice of Customer platform";
export const PROMO = "Every feature. Free. Forever.";

export const NAV = [
  { href: "/features", label: "Features" },
  { href: "/ai", label: "AI" },
  { href: "/security", label: "Security" },
  { href: "/deployment", label: "Deployment" },
  { href: "/use-cases", label: "Use cases" },
  { href: "/pricing", label: "Pricing" },
  { href: "/about", label: "About us" },
];

export const FOOTER = [
  {
    title: "Product",
    links: [
      { href: "/features", label: "Features" },
      { href: "/ai", label: "AI" },
      { href: "/use-cases", label: "Use cases" },
      { href: "/pricing", label: "Pricing" },
    ],
  },
  {
    title: "Trust",
    links: [
      { href: "/security", label: "Security" },
      { href: "/open-source", label: "Open source" },
      { href: "/deployment", label: "Deployment" },
      { href: "/docs", label: "API docs" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About us" },
      { href: COMPANY.url, label: COMPANY.name },
      { href: "/contact", label: "Contact" },
      { href: GITHUB_URL, label: "GitHub" },
      { href: "/login", label: "Log in" },
      { href: "/register", label: "Start free" },
    ],
  },
];

export const PILLARS = [
  {
    icon: "github",
    title: "Open source",
    text: "Read every line, audit it, fork it. No black box between you and your customers' words.",
    href: "/open-source",
  },
  {
    icon: "shield",
    title: "Security first",
    text: "Team isolation, role-based access, hashed API keys and secrets that never leave the server.",
    href: "/security",
  },
  {
    icon: "server",
    title: "Deploy anywhere",
    text: "Our cloud, your servers, a single-tenant instance or your own database. Your data, your rules.",
    href: "/deployment",
  },
];

export const STATS = [
  { value: "20+", label: "question types" },
  { value: "$0", label: "forever, every feature" },
  { value: "100%", label: "open source" },
  { value: "MCP", label: "native AI agent tools" },
];

export const FEATURE_GROUPS = [
  {
    id: "build",
    icon: "pencil",
    title: "Build",
    text: "A survey builder that keeps up with real research.",
    items: [
      { title: "20+ question types", text: "Single and multi choice, dropdown, NPS, rating, matrix, ranking, MaxDiff, date, number, email, file upload and paragraphs." },
      { title: "Voice and video answers", text: "Respondents record audio or video right in the browser. AI transcribes and tags topics." },
      { title: "Logic and branching", text: "Skip, show and jump rules written as plain sentences, with a visual map of every path." },
      { title: "Piping and variables", text: "Reuse earlier answers and URL parameters in later questions and messages." },
      { title: "Languages", text: "Translate a survey into many languages and let respondents switch on the fly." },
      { title: "Themes and branding", text: "Colours, typography, logo and layout that match your brand. Custom HTML, CSS and JavaScript blocks." },
      { title: "Version history", text: "Drafts, publishing and a full revision history with one-click restore." },
      { title: "Import from documents", text: "Drop a PDF or DOCX questionnaire and get a ready-to-edit survey." },
    ],
  },
  {
    id: "collect",
    icon: "send",
    title: "Collect",
    text: "Reach customers wherever they are.",
    items: [
      { title: "Share links", text: "Multiple collectors per survey, each with its own settings, password and response limit." },
      { title: "Website widget", text: "Embed a survey on any site. Trigger it on delay, scroll, click or page, with frequency capping." },
      { title: "Email campaigns", text: "Drag-and-drop email editor, contact lists, scheduling, reminders and personal links." },
      { title: "First question in email", text: "Respondents answer the first question straight from their inbox." },
      { title: "Branch networks", text: "Import your branch directory and route feedback to the right location." },
      { title: "Your own SMTP", text: "Send from your domain using your mail server." },
      { title: "Bot protection", text: "Cloudflare Turnstile captcha and password-protected collectors." },
      { title: "Custom subdomains", text: "Publish surveys on your-brand.insightomat.com." },
    ],
  },
  {
    id: "analyze",
    icon: "chart",
    title: "Analyze",
    text: "From raw answers to decisions.",
    items: [
      { title: "Live results", text: "Charts for every question that update as answers arrive." },
      { title: "Dashboards", text: "Build shareable dashboards with trends, gauges, tables and stacked charts." },
      { title: "Filters and segments", text: "Combine conditions on any question, date range and collector. Save filters for the team." },
      { title: "Topics and sentiment", text: "AI codes open-ended answers into your topic lists and scores sentiment." },
      { title: "Root-cause analysis", text: "Ask why a score moved and get an answer grounded in the responses." },
      { title: "Response table", text: "Read every answer, including transcripts, recordings and files." },
      { title: "Export", text: "Download results as XLSX or CSV for your BI stack." },
    ],
  },
  {
    id: "team",
    icon: "team",
    title: "Collaborate",
    text: "Built for teams, not just individuals.",
    items: [
      { title: "Teams and roles", text: "Owner, editor and viewer roles. Separate teams keep data apart." },
      { title: "Folders and sharing", text: "Organise surveys and dashboards in folders with per-folder access." },
      { title: "Invitations", text: "Invite colleagues by email and see who has access to what." },
      { title: "Usage overview", text: "See daily usage of emails and AI per team." },
    ],
  },
  {
    id: "integrate",
    icon: "code",
    title: "Integrate",
    text: "Everything the panel can do, your code can do too.",
    items: [
      { title: "REST API", text: "Every account feature is available through a documented REST API." },
      { title: "OpenAPI", text: "A machine-readable OpenAPI spec generated from the same catalog." },
      { title: "MCP server", text: "Connect Cursor, Claude or any MCP client and manage surveys with AI." },
      { title: "API keys", text: "Per-team Bearer keys that inherit the creator's role." },
    ],
  },
];

export const AI_FEATURES = [
  { icon: "chat", title: "AI agent in the panel", text: "Ask the agent to create a survey, change logic, launch a campaign or summarise results. It uses the same tools as the public MCP server." },
  { icon: "sparkles", title: "Survey from a brief", text: "Describe your goal in a sentence or upload a PDF or DOCX. Get a structured survey with logic in seconds." },
  { icon: "chat", title: "AI follow-up questions", text: "When an answer is too short, AI asks one smart follow-up, like a skilled interviewer would." },
  { icon: "filter", title: "Topic coding", text: "Open answers, transcripts and video are tagged with your own topic lists. No manual coding." },
  { icon: "trend", title: "Sentiment", text: "Every open answer gets a sentiment score you can chart and filter on." },
  { icon: "search", title: "Why analysis", text: "Ask why NPS dropped in a branch and get an evidence-backed explanation with quotes." },
  { icon: "storage", title: "Test data", text: "Generate realistic dummy responses to test logic and dashboards before launch." },
  { icon: "code", title: "MCP native", text: "Connect any MCP-compatible assistant to your account with an API key." },
];

export const SECURITY_POINTS = [
  { icon: "team", title: "Team isolation", text: "Every query is scoped to a team. Members only see surveys and dashboards they have access to." },
  { icon: "lock", title: "Role-based access", text: "Owners manage keys, mail and members. Editors build. Viewers read. Enforced on every API call." },
  { icon: "shield", title: "Hashed API keys", text: "API keys are stored only as a hash and shown once. Lost keys are revoked, never revealed." },
  { icon: "mail", title: "Secrets stay server-side", text: "SMTP passwords are encrypted and never returned by the API, the panel or the AI agent." },
  { icon: "check", title: "Bot protection", text: "Cloudflare Turnstile and collector passwords keep spam out of your data." },
  { icon: "server", title: "Your infrastructure", text: "Self-host on your servers, run single tenant or point the app at your own database." },
  { icon: "github", title: "Auditable code", text: "The full source is public. Your security team can review it before you deploy." },
  { icon: "database", title: "Data ownership", text: "Export everything at any time. No lock-in, no hidden copies." },
];

export const DEPLOY_OPTIONS = [
  {
    id: "cloud",
    icon: "globe",
    title: "Insightomat Cloud",
    text: "Sign up and start in a minute. We run, update and back up the platform.",
    points: ["Free forever", "Ready in a minute", "Automatic updates"],
  },
  {
    id: "self-hosted",
    icon: "server",
    title: "Self-hosted",
    text: "Run the open-source app on your own servers or private cloud.",
    points: ["Your network, your firewall", "Plain Node.js with PM2", "Full source access"],
  },
  {
    id: "single-tenant",
    icon: "building",
    title: "Single tenant",
    text: "A dedicated instance for one organisation, isolated from everyone else.",
    points: ["Dedicated app and database", "Your region of choice", "Custom domain"],
  },
  {
    id: "own-database",
    icon: "database",
    title: "Your database",
    text: "Point Insightomat at your own MongoDB and object storage. Data never leaves your account.",
    points: ["Your MongoDB cluster", "Your S3-compatible storage", "Your AI provider key"],
  },
];

export const REQUIREMENTS = [
  { title: "Node.js 20+", text: "Runs as a standard Next.js app." },
  { title: "MongoDB", text: "Any MongoDB 6+ instance or Atlas cluster." },
  { title: "Object storage", text: "Optional. S3 or Cloudflare R2 for recordings and files." },
  { title: "AI provider", text: "Optional. An OpenAI-compatible API key enables AI features." },
  { title: "Mail", text: "Optional. Your SMTP server or Resend for campaigns." },
];

export const USE_CASES = [
  { icon: "gauge", title: "Customer experience and NPS", text: "Track NPS and CSAT after every interaction. AI explains what drives promoters and detractors." },
  { icon: "map-pin", title: "Branch and store networks", text: "Collect feedback per location, compare branches on dashboards and find where to act first." },
  { icon: "home", title: "In-product feedback", text: "Trigger a widget on the right page at the right moment and hear users while they use your product." },
  { icon: "team", title: "Employee experience", text: "Run engagement and pulse surveys with anonymous links and team-level dashboards." },
  { icon: "chart", title: "Market research", text: "MaxDiff, ranking and matrix questions with response limits per collector and clean exports." },
  { icon: "chat", title: "Voice of the customer interviews", text: "Let customers speak. Audio and video answers are transcribed and coded into topics." },
];

export const FAQ = [
  { q: "Is it really free?", a: "Yes. Every feature is free, forever. No trials, no seat limits behind a paywall, no credit card." },
  { q: "Why is it free?", a: "We believe feedback tools should not be a tax on listening to customers. The code is open source and we want as many teams as possible to use it." },
  { q: "Is there a catch?", a: "No. Fair-use limits on emails and AI usage protect the shared cloud. Ask us and we will raise them, or self-host and set your own." },
  { q: "Can I host it myself?", a: "Yes. Run it on your servers, as a single-tenant instance or on your own database. We are happy to help you set it up." },
  { q: "Which AI models does it use?", a: "Any OpenAI-compatible provider. On self-hosted setups you bring your own key, so prompts and answers stay in your account." },
  { q: "Who owns the data?", a: "You do. Export everything at any time. On self-hosted setups nothing ever reaches us." },
];

export const CONTACT_TOPICS = [
  { id: "cloud", label: "Cloud" },
  { id: "self-hosted", label: "Self-hosted" },
  { id: "single-tenant", label: "Single tenant" },
  { id: "own-database", label: "Own database" },
  { id: "other", label: "Other" },
];

export function contactTopic(value) {
  const id = String(value || "").trim();
  return CONTACT_TOPICS.find((topic) => topic.id === id) || null;
}
