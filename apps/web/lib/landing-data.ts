export interface NavItem {
  label: string;
  href: string;
}

export interface FeaturePillar {
  number: string;
  title: string;
  summary: string;
  href: string;
}

export interface ResumeCheckItem {
  label: string;
  status: "pass" | "attention";
  detail: string;
}

export interface ResumeKeyword {
  term: string;
  matched: boolean;
}

export interface MockTrack {
  id: "technical" | "projects" | "behavioral";
  label: string;
  duration: string;
  focus: string;
  prompt: string;
  candidateCue: string;
  rubric: { criterion: string; note: string; met: boolean }[];
}

export interface InterviewSlot {
  id: string;
  day: string;
  dateLabel: string;
  timeIst: string;
  interviewer: string;
  role: string;
  format: string;
}

export interface WorkflowStep {
  number: string;
  title: string;
  description: string;
  meta: string;
}

export interface AudienceCard {
  label: string;
  title: string;
  description: string;
  highlights: string[];
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Resume", href: "#resume" },
  { label: "Interviews", href: "#interviews" },
  { label: "Real Interviewers", href: "#real-interviewers" },
  { label: "Dashboard", href: "#dashboard" },
];

export const FEATURE_PILLARS: FeaturePillar[] = [
  {
    number: "01",
    title: "Resume Intelligence",
    summary:
      "Separate readability checks, job-description matching, and grounded bullet rewrites.",
    href: "#resume",
  },
  {
    number: "02",
    title: "AI Mock Interviews",
    summary:
      "Practice structured technical, project, and behavioral prompts with clear rubric feedback.",
    href: "#interviews",
  },
  {
    number: "03",
    title: "Real Interviewer Connection",
    summary:
      "Book 1-on-1 live human sessions in IST with privacy-first rooms and reviewed reports.",
    href: "#real-interviewers",
  },
  {
    number: "04",
    title: "Career Preparation Dashboard",
    summary:
      "Keep resume status, upcoming IST slots, retry eligibility, and exercises in one place.",
    href: "#dashboard",
  },
];

export const READABILITY_CHECKS: ResumeCheckItem[] = [
  {
    label: "Text extraction",
    status: "pass",
    detail: "Single-column PDF parses cleanly across all sections.",
  },
  {
    label: "Required sections",
    status: "pass",
    detail: "Contact, Education, Skills, and Projects detected.",
  },
  {
    label: "Action verbs & metrics",
    status: "attention",
    detail: "2 project bullets can clarify measurable scope without guessing numbers.",
  },
  {
    label: "Weak phrasing",
    status: "attention",
    detail: "Replace passive wording like “worked on” with specific verbs.",
  },
];

export const JD_MATCH_KEYWORDS: ResumeKeyword[] = [
  { term: "TypeScript", matched: true },
  { term: "React", matched: true },
  { term: "REST APIs", matched: true },
  { term: "PostgreSQL", matched: true },
  { term: "Git workflow", matched: true },
  { term: "Unit testing", matched: false },
  { term: "API error handling", matched: false },
  { term: "Responsive CSS", matched: true },
];

export const GROUNDED_REWRITE_SAMPLE = {
  section: "Projects · Student Task Board",
  before: "Worked on a task web app using React and PostgreSQL for our college team.",
  after:
    "Built a task board with React and PostgreSQL for a four-member college project, organizing assignments and status updates across shared views.",
  groundingNote:
    "Verified against your submitted project notes. No unverified metrics, employers, or tools added.",
};

export const MOCK_TRACKS: MockTrack[] = [
  {
    id: "technical",
    label: "Technical",
    duration: "25 min practice",
    focus: "Core concepts & problem framing",
    prompt:
      "Walk through how you would structure API error handling and loading states on a form that submits user data.",
    candidateCue:
      "Outline validation first, then explain how duplicate submissions and network timeouts are handled clearly for the user.",
    rubric: [
      {
        criterion: "Problem decomposition",
        note: "Separated client validation, server errors, and retry state.",
        met: true,
      },
      {
        criterion: "Edge-case awareness",
        note: "Mentioned network failure; add notes on idempotent retries.",
        met: false,
      },
      {
        criterion: "Communication clarity",
        note: "Structured answer in logical steps with concise terms.",
        met: true,
      },
    ],
  },
  {
    id: "projects",
    label: "Project Deep Dive",
    duration: "20 min practice",
    focus: "Ownership & trade-offs",
    prompt:
      "In your final-year college project, what was the hardest database or state bug you encountered, and how did you diagnose it?",
    candidateCue:
      "Focus on what you personally investigated, the tools or logs you used, and why you chose the final fix.",
    rubric: [
      {
        criterion: "Clear personal role",
        note: "Distinguished your API work from teammate UI changes.",
        met: true,
      },
      {
        criterion: "Debugging method",
        note: "Explained query inspection and reproduction steps.",
        met: true,
      },
      {
        criterion: "Trade-off reflection",
        note: "State what you would simplify or test earlier next time.",
        met: false,
      },
    ],
  },
  {
    id: "behavioral",
    label: "Behavioral",
    duration: "15 min practice",
    focus: "Collaboration & clarity",
    prompt:
      "Tell me about a time your team changed scope close to a demo deadline. How did you decide what to finish first?",
    candidateCue:
      "Keep context short, name the priority trade-off you made, and share what the team delivered on time.",
    rubric: [
      {
        criterion: "Concise context",
        note: "Established timeline and constraints in under 30 seconds.",
        met: true,
      },
      {
        criterion: "Prioritization logic",
        note: "Focused on core demo path before secondary polish.",
        met: true,
      },
      {
        criterion: "Concrete takeaway",
        note: "Connect the lesson to how you plan sprints going forward.",
        met: false,
      },
    ],
  },
];

export const INTERVIEW_SLOTS: InterviewSlot[] = [
  {
    id: "slot-1",
    day: "Sat",
    dateLabel: "26 Dec",
    timeIst: "5:00 PM IST",
    interviewer: "Rohan Verma",
    role: "Senior Frontend Engineer",
    format: "45 min · Live video",
  },
  {
    id: "slot-2",
    day: "Sun",
    dateLabel: "27 Dec",
    timeIst: "11:30 AM IST",
    interviewer: "Ananya Iyer",
    role: "Backend Engineer",
    format: "45 min · Live video",
  },
  {
    id: "slot-3",
    day: "Mon",
    dateLabel: "28 Dec",
    timeIst: "7:00 PM IST",
    interviewer: "Karthik Nair",
    role: "Full-Stack Engineer",
    format: "45 min · Live video",
  },
];

export const DASHBOARD_EXERCISES = [
  {
    title: "Add 1 concise bullet explaining API validation",
    source: "Resume review",
    status: "In progress",
  },
  {
    title: "Re-answer project debugging prompt in 90 seconds",
    source: "AI practice",
    status: "Up next",
  },
  {
    title: "Run camera and microphone check before Saturday slot",
    source: "Live interview",
    status: "Ready",
  },
];

export const WORKFLOW_STEPS: WorkflowStep[] = [
  {
    number: "01",
    title: "Upload or build your resume",
    description:
      "Start with a text-based PDF or build from scratch. Review separate readability and job-match checks, apply grounded edits, and export a clean PDF.",
    meta: "1 free resume export · Failed exports never spend your allowance",
  },
  {
    number: "02",
    title: "Practice with focused AI rounds",
    description:
      "Walk through role-relevant technical, project, and behavioral prompts so your structure and explanations are sharp before you meet someone live.",
    meta: "Clear rubric notes · Built for students with or without work history",
  },
  {
    number: "03",
    title: "Book a live human interview",
    description:
      "Pick a time in IST via individual INR checkout or a college-sponsored seat. Receive a human-reviewed feedback report and targeted exercises.",
    meta: "Recording off in Release 1 · 1 included retry on unsuccessful 1st attempt",
  },
];

export const AUDIENCE_CARDS: AudienceCard[] = [
  {
    label: "Students",
    title: "Built for first-time candidates",
    description:
      "No fake scores or fabricated job history. Highlight real degrees, coursework, and projects honestly.",
    highlights: [
      "1 free ATS-friendly PDF export",
      "Estimate scores separated from JD match",
      "Clear IST scheduling and retry status",
    ],
  },
  {
    label: "Colleges",
    title: "Structured placement readiness",
    description:
      "Sponsor cohort seats so students bypass checkout, while coordinators track aggregate batch progress.",
    highlights: [
      "Cohort-isolated invites and seat quotas",
      "Aggregate attendance and readiness views",
      "Private student interview notes stay protected",
    ],
  },
  {
    label: "Interviewers",
    title: "Calm, high-signal evaluations",
    description:
      "Set weekly IST availability, inspect the student’s resume ahead of time, and publish verified feedback.",
    highlights: [
      "Structured scorecard and private notes",
      "Optional AI drafting with manual control",
      "Fair technical-event logs instead of proctor scores",
    ],
  },
];
