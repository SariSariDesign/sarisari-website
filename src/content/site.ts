/**
 * Site copy — the reviewable source of truth for the homepage, ported verbatim from
 * the Claude-Design comp (decoded to `.context/decoded-template.html`).
 * ⚠️ = drafted / placeholder, pending Zach/Patti sign-off · everything else is comp-verbatim.
 * Full narrative + follow-ups tracked in content/copy-deck.md.
 */

export const BOOKING_URL = "https://calendly.com/sarisari/30min";
/** Per-offer booking links. */
export const AUDIT_BOOKING_URL = "https://calendly.com/sarisari/the-audit";
export const DIAGNOSTIC_BOOKING_URL = "https://calendly.com/sarisari/sari-sari-activation-sprint-intro-call";
export const DESIGN_PLUS_BOOKING_URL = "https://calendly.com/sarisari/design-plus";
export const DESIGN_PARTNER_BOOKING_URL = "https://calendly.com/sarisari/the-design-partner";
/**
 * Every "Book a call" not tied to an offer opens the on-site booking page, which embeds
 * BOOKING_URL (30 min). The /start ads page and /contact still use BOOKING_URL directly.
 */
export const INTRO_URL = "/intro";
export const DIAGNOSTIC_URL = "/services/activation-diagnostic";
/** Free activation scorecard (lead magnet). Standalone page; backend in /api/scorecard-request. */
export const SCORECARD_URL = "/scorecard-preview";
export const CONTACT_EMAIL = "hello@sarisari.design"; // ⚠️ confirm address
export const LINKEDIN_URL = "https://www.linkedin.com/company/sarisaridesign"; // ⚠️ confirm URL

/**
 * Engagement terms — the comp shipped these as [BRACKET] placeholders. Drafted below,
 * flagged ⚠️ until Zach/Patti confirm. Interpolated into pricing terms + FAQ answers.
 */
export const terms = {
  noticePeriod: "30 days", // confirmed 2026-10-26
  pauseHoldPeriod: "30 days", // confirmed 2026-10-26: slot held 30 days, then may be filled; no banked days or prorating
  startLeadTime: "two weeks", // confirmed 2026-10-26
};

export const nav = {
  links: [
    { label: "Services", href: "/#services" },
    { label: "Work", href: "/#work" },
    { label: "Pricing", href: "/#pricing" },
    { label: "About", href: "/#about" },
    { label: "FAQ", href: "/#faq" },
  ],
  cta: { label: "Book a call", href: INTRO_URL },
};

/**
 * Hero headline A/B/C — comp shipped an author-facing switcher; A is the production
 * default. B/C are sanctioned alternates (recorded in copy-deck). The headline renders
 * in the editorial italic serif; option C is a centered two-line pairing.
 */
export const hero = {
  eyebrow: "For Seed to Series A founders",
  headline: "Design that turns users into regulars.",
  subhead:
    "Sari Sari is a senior-led design and development studio helping founders launch, fix and grow products people trust.",
  ctas: [
    { label: "Book a call", href: INTRO_URL, variant: "primary" as const },
    { label: "Get free Scorecard", href: SCORECARD_URL, variant: "secondary" as const },
  ],
  marquee: {
    // The 13 clients. Grey silhouettes live in /public/logos; `mark: null` renders the
    // name as a wordmark. ⚠️ confirm logo permissions before launch.
    logos: [
      { name: "Selfbook", mark: "/logos/selfbook.png" },
      { name: "Silk & Sonder", mark: "/logos/silksonder.png" },
      { name: "Lions & Lambs", mark: "/logos/lionslambs.png" },
      { name: "SWS Gifts", mark: null },
      { name: "Liberty Call", mark: null },
      { name: "Funding Solutions", mark: "/logos/fundingsolutions.png" },
      { name: "Lendzi", mark: "/logos/lendzi.png" },
      { name: "Signal Verified", mark: "/logos/signalverified.png" },
      { name: "NutriSnap", mark: null },
      { name: "Disco", mark: "/logos/disco.svg" },
      { name: "Nervana", mark: "/logos/nervana.png" },
      { name: "Kenchan", mark: "/logos/kenchan.png" },
      { name: "Kocah", mark: null },
    ],
  },
};

export type Service = {
  n: string;
  title: string;
  body: string;
  /** Image shown when the row is open; null renders the hatch placeholder. */
  media?: string | null;
  /** Keyword tags shown when open (Supply caps). */
  tags?: string[];
  link?: { label: string; href: string };
};

export const services = {
  seeAll: { label: "See all services", href: "/services" },
  eyebrow: "",
  headline: "Design, research and code under one roof.",
  intro:
    "Senior designers and developers working on the numbers that matter most: conversion, activation, retention.",
  // Expandable rows: title collapsed; open shows `media` (client work or a placeholder),
  // a one-line body and keyword tags.
  cards: [
    {
      n: "01",
      title: "Digital products",
      media: "/work/lendzi-dashboard.webp",
      body: "From idea to a launched product, aimed at the metric your next round depends on.",
      tags: ["Product strategy", "Product discovery", "MVP design", "Prototyping", "AI product UX", "Launch"],
    },
    {
      n: "02",
      title: "UX/UI design",
      media: "/work/funding-solutions.webp",
      body: "Flows and screens that make your product easy to start, and look like the company you've become.",
      tags: ["User flows", "Wireframes", "UI design", "Onboarding & activation", "Mobile & responsive", "Accessibility (WCAG)"],
    },
    {
      n: "03",
      title: "Design systems",
      media: "/work/fs-design-system.webp",
      body: "A component library your developers build from, so new features ship faster and stay consistent.",
      tags: ["Component libraries", "Design tokens", "Figma libraries", "Annotated dev handoff"],
    },
    {
      n: "04",
      title: "User testing & research",
      media: "/work/user-research.webp",
      body: "We don't rely on just best practices or AI-generated personas. We watch real users try your product and show you where they stall and why.",
      tags: ["Usability testing", "User interviews", "Competitor analysis", "Funnel & analytics review", "Activation audits"],
    },
    {
      n: "05",
      title: "Full-stack development",
      media: "/work/kenchan-ramen.webp",
      body: "We build what we design, on your stack, so it goes live the way it was designed.",
      tags: ["Web apps", "Front-end & back-end", "Shopify", "AI features & integrations", "APIs & databases", "Dev guidance"],
    },
    {
      n: "06",
      title: "Branding & marketing support",
      media: "/work/lendzi-brand.webp",
      body: "A brand, site and pitch deck that make an early company look as credible as its product.",
      tags: ["Brand identity", "Websites", "Landing pages", "Pitch decks & investor collateral", "Launch assets"],
    },
  ] satisfies Service[],
};

/**
 * Use cases: four problems, each pointing at one offer. The image is a hero print that
 * drops into the card on scroll (`print` = index in `work.regulars`). `offer` is the id of
 * the pricing card the button scrolls to and highlights.
 * ⚠️ Card images should become variants so they don't repeat the case study images.
 */
export const useCases = {
  headline: "How can we help?",
  cards: [
    {
      print: 2, // Disco
      problem: "Users sign up, then disappear",
      outcome: "Find where they leave and fix that first.",
      offer: { id: "offer-audit", label: "The Audit" },
    },
    {
      print: 4, // NutriSnap
      problem: "It looks like every other AI-built app",
      outcome: "Give it a look and flow that's yours.",
      offer: { id: "offer-diagnostic", label: "The Diagnostic" },
    },
    {
      print: 1, // Funding Solutions
      problem: "You're launching something new",
      outcome: "Brand, product and site, designed and built together.",
      offer: { id: "offer-design-plus", label: "Design+" },
    },
    {
      print: 0, // Kenchan
      problem: "Your roadmap is stuck waiting on a design hire",
      outcome: "A senior team that starts in two weeks.",
      offer: { id: "offer-design-partner", label: "The Design Partner" },
    },
  ],
};

/** A portfolio piece in the hero clutter and the Our Regulars gallery wall. */
export type PortfolioPiece = {
  client: string;
  /** Client-work image; null renders the hatch placeholder. */
  image: string | null;
  /** Print aspect ratio (CSS `aspect-ratio`), kept identical while hanging and landed. */
  aspect: string;
  /** Slug of the matching case study, if any (links once that case study is published). */
  caseStudy?: string;
};

export const work = {
  eyebrow: "",
  headline: "Our Recent Clients",
  // Six pieces hang in the hero like stock in a sari-sari store window and fall onto this
  // gallery wall on scroll: the visual hook before Services. ⚠️ Disco (unbranded),
  // Lendzi and the sixth piece still need images.
  regulars: [
    {
      client: "Kenchan Ramen",
      image: "/work/kenchan-ramen.webp",
      aspect: "4/3",
      caseStudy: "kenchan-ramen",
    },
    {
      client: "Funding Solutions",
      image: "/work/funding-solutions.webp",
      aspect: "4/3",
      caseStudy: "funding-solutions",
    },
    { client: "Disco", image: "/work/disco-print.webp", aspect: "4/3", caseStudy: "disco" },
    { client: "Lendzi", image: "/work/lendzi-print.webp", aspect: "1/1", caseStudy: "lendzi" },
    { client: "NutriSnap", image: "/work/nutrisnap.webp", aspect: "6/7", caseStudy: "nutrisnap" },
    { client: "Lendzi dashboard", image: "/work/lendzi-dashboard.webp", aspect: "4/3" },
  ] satisfies PortfolioPiece[],
};

/** Homepage Case Studies section copy; the studies themselves live in `content/case-studies`. */
export const caseStudiesSection = {
  seeAll: { label: "See all work", href: "/work" },
  eyebrow: "",
  headline: "Freshly stocked",
  // Editorial layout: Kenchan square, Funding Solutions portrait (dropped lower),
  // NutriSnap wide below. Tiles link only once the case study is published.
  // Frame backgrounds are CSS gradients matched to each project image's own backdrop.
  tiles: [
    {
      slug: "kenchan-ramen",
      title: "A bundle feature that drove 37% of digital revenue",
      tags: ["E-commerce", "Conversion", "Shopify"],
      color: "radial-gradient(120% 90% at 0% 100%, #216eb9 0%, rgba(33,110,185,0) 60%), #20307a",
      layout: "square" as const,
      fill: true,
    },
    {
      slug: "funding-solutions",
      title: "Turning high-stakes loan ops into a self-serve lending pipeline",
      tags: ["Fintech", "0→1 design", "B2B tools"],
      color: "linear-gradient(110deg, #2b1342 0%, #281c47 30%, #4a5f9a 68%, #7cc0dd 100%)",
      layout: "portrait" as const,
      fill: true,
    },
    {
      slug: "nutrisnap",
      title: "Translating nutrition science into a first session people trust",
      tags: ["Health", "Activation", "AI-built app"],
      color: "linear-gradient(160deg, #d2c4b4 0%, #c9b9a8 45%, #98877a 100%)",
      layout: "wide" as const,
      fill: true,
    },
    {
      slug: "disco",
      title: "Why 94% signup completion didn't matter",
      tags: ["Health", "Activation", "AI product UX"],
      color: "#d9c7b0",
      layout: "square" as const,
      // The cover photo fills the square frame (centered crop).
      fill: true,
    },
    {
      slug: "lendzi",
      title: "Why AI couldn't fix a logo that was blending in",
      tags: ["Fintech", "Brand identity", "A/B test"],
      color: "#0b4652",
      // Square, side by side with Disco (cols 7–12, no drop).
      layout: "pair" as const,
      // Animated cover; the poster is the case study image.
      video: "/work/lendzi-cover.mp4",
    },
  ],
};

/** Process section (homepage): the belief statement and three pinned principles. */
export const pointOfView = {
  line1: "AI makes building easy.",
  // `underline` is the word that gets the hand-drawn underline.
  line2: { before: "We make it ", underline: "clear", after: ": what's wrong, what to fix first, and why." },
  principles: [
    {
      title: "Machine speed, human curation.",
      body: "Our generative tools handle the heavy lifting. We bring the taste, vision, and gut instincts to make sure your work really resonates.",
    },
    {
      title: "Built on trust from day one.",
      body: "Sari-sari stores run on familiarity. We bake that same trust into critical moments, so first-timers turn into regulars—whatever your industry.",
    },
    {
      title: "Real people beat guesswork.",
      body: "We put our work in front of actual users, watch where they hesitate, and fix it. We don't guess—we build around real feedback.",
    },
  ],
};

export const process = {
  eyebrow: "How we work",
  headline: "A double diamond pointed at a metric.",
  intro:
    "We widen to find the real problem, narrow to the one worth solving, then do it again on the solution. Each phase is judged on whether the number moved, not on how the screens look.",
  steps: [
    {
      n: "01",
      title: "Discover",
      body: "We watch real users and read your funnel data until we can name the step where people drop off.",
      when: "Week 1",
    },
    {
      n: "02",
      title: "Define",
      body: "We pick one metric to move and agree what a win looks like before any design starts.",
      when: "Week 2",
    },
    {
      n: "03",
      title: "Design",
      body: "A working prototype in week three, tested with your users, narrowed to the version that performs.",
      when: "Weeks 3–6",
    },
    {
      n: "04",
      title: "Ship",
      body: "We build it, ship it, and read the numbers with you, then keep going on the next drop-off.",
      when: "Weeks 7+",
    },
  ],
};

export const why = {
  eyebrow: "Why Sari Sari?",
  headline: "Four options on your desk. Here's ours.",
  items: [
    {
      title: "Versus hiring a Head of Design.",
      body: "Six months to hire, $400K+ loaded, and one person still can't cover design and development. We're live in weeks, and we'll help you hand off to an in-house team when the time is right.",
    },
    {
      title: "Versus a dev shop.",
      body: "They build what they're told. Nobody there owns whether it converts. We bring the product judgment first, then write the code ourselves.",
    },
    {
      title: "Versus a brand agency.",
      body: "Beautiful decks, then a handoff cliff and an invoice for every revision. We ship working product, and we stay after launch.",
    },
    {
      title: "Versus patching it yourself.",
      body: "The most expensive option, because it never ends. Work out what one point of conversion is worth at your volume, then compare.",
    },
  ],
};

export const about = {
  eyebrow: "",
  headline: "Who you'll work with",
  members: [
    {
      name: "Zach Chaco",
      role: "CEO & Co-Founder",
      bio: "Producer. Previously Meta, Disney.",
      photo: "/team/zach-chaco.jpg",
    },
    {
      name: "Patricia Capiral",
      role: "Chief Creative Officer & Co-Founder",
      bio: "Designer. Previously Selfbook, Silk & Sonder.",
      photo: "/team/patricia-capiral.jpg",
    },
  ],
};

export type Testimonial = {
  /** null = quote pending sign-off; renders a placeholder card. */
  quote: string | null;
  name: string;
  role: string | null;
  company: string;
  photo: string | null;
};

export const testimonials = {
  eyebrow: "",
  headline: "Ask our regulars.",
  // Approved quotes only, in this order. Steve (NutriSnap) and Steve C. (Lions & Lambs)
  // are pending approval: add them here once approved. Do not fabricate.
  items: [
    {
      quote:
        "The speed of delivery and the quality of delivery is so excellent. You guys unblocked a huge work stream so quickly and efficiently.",
      name: "Eris Hanson-Cooper",
      role: "Founder & CEO",
      company: "Disco",
      photo: null,
    },
    {
      quote:
        "The five findings are spot on, and the usability session data makes them hard to argue with... The things I knew felt off but couldn't articulate this clearly. Your diagnostic gave me a clear punch list to work from. Highly recommend giving your process a shot; you have nothing to lose.",
      name: "Michael Campbell",
      role: "CEO",
      company: "Signal Verified",
      photo: "/testimonials/michael-campbell.webp",
    },
    {
      quote:
        "Sari Sari provided a much-needed, research-informed refresh for my live mobile app. They not only helped tear down every single screen, but also suggested helpful recommendations which were simple to test. I am so grateful they spent the time to dive into every detail and ask clarifying questions along the way - I felt they really understood my business and objectives.",
      name: "Nora Rabah Rodden",
      role: "Founder",
      company: "Nervana",
      photo: null,
    },
    {
      quote:
        "Sari Sari didn't just execute a feature request—they reframed it into a validation question and shipped proof in a day. That bundle test went on to become one of the most reliable revenue levers in our digital channel.",
      name: "Jed G.",
      role: "Cofounder",
      company: "Kocah",
      photo: null,
    },
    {
      quote:
        "The appearance of my company now is just so much more professional thanks to the amazing talents of the Sari Sari designers…",
      name: "Jherray Babida",
      role: "President",
      company: "Social Wine & Spirit",
      photo: null,
    },
  ] satisfies Testimonial[],
};

/**
 * Homepage pricing (Batch 6). The services pages still read `pricing` below. Ids let the
 * use-case buttons scroll to and highlight a card.
 */
export const homePricing = {
  headline: "Ready to get started?",
  scale: {
    // The featured card: a defined 90-day project (formerly Activation Build).
    id: "offer-design-plus",
    kicker: "3-Month Minimum",
    name: "Design+",
    price: "$8,000+",
    period: "/ month",
    summary: "A senior team that designs and ships one defined project.",
    // ⚠️ Drafted for the 90-day project; the old list was retainer terms (cancel anytime, open roadmap).
    features: [
      { title: "One defined project.", body: "A launch, a redesign or a new feature set, scoped up front." },
      { title: "Shipped in 90 days.", body: "A set timeline with a ship date." },
      { title: "We build it, or guide your developers.", body: "Design + dev guidance from $8K/mo, or design + development from $16K/mo." },
      { title: "Diagnostic fee credited.", body: "If you start within 30 days of your Diagnostic." },
    ] as { title: string; body?: string }[],
    grow: { label: "Need Design+Development?", href: "/services/retainers" },
    cta: { label: "Book a call", href: DESIGN_PLUS_BOOKING_URL },
  },

  offers: [
    {
      id: "offer-audit",
      kicker: "7 days",
      name: "The Audit",
      price: "$1,500",
      bestFor: "Finding clarity on where users leave any single flow.",
      includes: "A scorecard and a teardown.",
      cta: { label: "Book a call", href: AUDIT_BOOKING_URL },
    },
    {
      id: "offer-diagnostic",
      kicker: "4 weeks",
      name: "The Diagnostic",
      price: "$6,000",
      bestFor: "Finding the biggest problem in a flow and redesigning the solution.",
      includes: "A scorecard, teardown, redesigned prototype, validation guide and 90-day roadmap.",
      cta: { label: "Book a call", href: DIAGNOSTIC_BOOKING_URL },
    },
    {
      // Ongoing retainer (formerly Scale).
      id: "offer-design-partner",
      kicker: "Ongoing",
      name: "The Design Partner",
      price: "From $8,000/mo",
      bestFor: "Fast-moving teams that need ongoing support on an open roadmap.",
      includes: "A senior design and engineering team. Cancel anytime.",
      cta: { label: "Book a call", href: DESIGN_PARTNER_BOOKING_URL },
    },
  ],
  offersHeading: "Start smaller, or stay longer",
  scorecard: {
    badge: "Free",
    kicker: "2 minutes",
    name: "Activation Scorecard",
    price: "$0",
    description: "Drop in your URL to get your activation score and the top 5 friction points stopping signups.",
    cta: { label: "Get free Scorecard", href: SCORECARD_URL },
    /** Image of the deliverable; null shows the hatch placeholder. ⚠️ pending */
    image: "/work/scorecard-preview.webp" as string | null,
  },
};

export const pricing = {
  eyebrow: "",
  headline: "No guesswork. One price.", // ⚠️ revisit: two retainer tiers now
  compare: { label: "Compare retainers", href: "/services/retainers" },
  retainer: {
    id: "offer-design-partner",
    price: "From $8,000",
    period: "/ month",
    description:
      "Priced per proposal. Product design expertise focused on getting you more customers that stay longer. Priced so you can move quickly. No long-term contracts.",
    cta: { label: "Book an intro call", href: INTRO_URL },
    // `body` is optional: some features are a single line.
    features: [
      {
        title: "One team for design, development, and strategy.",
        body: "Senior product experts that design and ship at the speed your startup actually moves.",
      },
      { title: "Design systems built to scale." },
      { title: "We shape the roadmap together; you decide on the direction." },
      {
        title: "We embed into your product team's rituals.",
        body: "Anything from standups and design workshops to test parties.",
      },
      {
        title: "We focus on where you're leaking customers.",
        body: "Not just prototypes and wireframes: product design that gets outcomes.",
      },
    ] as { title: string; body?: string }[],
  },
  offersHeading: "Not ready for a retainer? Start smaller.",
  // Lighter cards under the retainer hero. Prices per the 2026-10-20 sync.
  offers: [
    {
      id: "offer-audit",
      name: "Audit",
      price: "$1,500",
      body: "You give us the flow; we find where customers are leaking. You get a scorecard and a teardown of that flow with prioritized recommendations. Best if you've been guessing why users leave and want clarity.",
      cta: { label: "Try it for free", href: SCORECARD_URL },
    },
    {
      id: "offer-diagnostic",
      name: "Diagnostic",
      price: "$6,000",
      body: "We find the highest-impact fix, whether that's activation, conversion, or retention, and deliver a redesigned prototype you can implement. Best if you know where the leak is and want the fix.",
      cta: { label: "Book a call", href: DIAGNOSTIC_BOOKING_URL },
    },
    {
      id: "offer-build",
      name: "Build",
      price: "Let's talk",
      body: "Looking for something more? Got something big in the works?",
      cta: { label: "Book a call", href: INTRO_URL },
    },
  ],
};

export const faq = {
  eyebrow: "",
  headline: "Questions?",
  intro: { before: "Can't find your answer? Book a call or email us at ", email: "hello@sarisari.design", after: " to learn more." },
  cta: { label: "Book a call", href: INTRO_URL },
  items: [
    {
      q: "How soon can you start?",
      a: `Usually within ${terms.startLeadTime} of a signed agreement. The Audit and Diagnostic can start sooner. We keep a limited number of clients, so we'll confirm your date on the call.`,
    },
    {
      q: "How do you work with our developers?",
      a: "Two ways. We design and hand your developers annotated files they can build from, and stay on hand while they build. Or our developers build it with you, on your stack.",
    },
    {
      q: "What's the difference between Design+ and Design Partner?",
      a: "Design+ is one defined project on a set 90-day timeline. Design Partner is ongoing, with an open roadmap you steer month to month.",
    },
    {
      q: "Does the Diagnostic fee count toward Design+?",
      a: "Yes. Sign Design+ within 30 days of your Diagnostic delivery and the fee is credited toward it.",
    },
    {
      q: "Why you instead of AI tools, a freelancer or a hire?",
      a: `We use AI tools every day to move faster, and we're accountable for what to build and what to cut. A freelancer gives you one person's hours; a senior hire takes months to find. We're a senior design and development team that can start in ${terms.startLeadTime}.`,
    },
    {
      q: "What do we need ready before starting?",
      a: "A decision-maker who can join a weekly review, access to your analytics and users, and one owner on your side for approvals. We handle the rest of setup in week one.",
    },
    {
      q: "Who owns the files and IP?",
      a: "You do, once each invoice is paid. Design files, code and research live in accounts you control, and they stay yours if we stop working together.",
    },
    {
      q: "What if it isn't working?",
      a: `On Design Partner, give ${terms.noticePeriod} notice and stop paying, with no wind-down fees or penalties. Design+ has a 3-month minimum. We'd rather part cleanly than hold a client who isn't getting value.`,
    },
    {
      q: "Can we pause our partnership?",
      a: `Pause anytime. We hold your slot for ${terms.pauseHoldPeriod}. After that we may fill it, and you'd restart when one opens.`,
    },
    {
      q: "What happens when we hire our own designer?",
      a: "We hand over everything: files, design system and context, so your new designer starts where we left off.",
    },
    {
      q: "Do you only work with health and wellness companies?",
      a: "No. A lot of our work is in health, fintech and e-commerce, where users have to trust a product before they come back. We work with founders in any industry.",
    },
  ],
};

export const footerCta = {
  headline: "Tell us what you're building, or where it's stuck.",
  subhead:
    "Thirty minutes. We'll tell you what we'd change first, and whether we're the right team to do it.",
  cta: { label: "Book a call", href: INTRO_URL },
  secondary: { label: "Get free Scorecard", href: SCORECARD_URL },
};

export const footer = {
  // Left: ways to reach us. Right: legal + copyright.
  links: [
    { label: CONTACT_EMAIL, href: `mailto:${CONTACT_EMAIL}` },
    { label: "Say Hello", href: "/contact" },
    { label: "LinkedIn", href: LINKEDIN_URL },
  ],
  legal: [
    { label: "Privacy", href: "/privacy" },
    { label: "Terms", href: "/terms" },
  ],
  copyright: "© 2026 Sari Sari Design LLC",
};

/**
 * Thank-you pages, one per Calendly event (/thank-you/<slug>). Calendly redirects each
 * event type to its page; GTM tracks the page view as `call_booked`.
 */
export const thankYou = {
  title: "You're booked.",
  intro: "Your calendar invite is on its way to your inbox.",
  prepHeading: "To get the most out of the call, have these ready:",
  next: "Want a head start before we talk? Run your free Activation Scorecard and we'll have your top friction points in hand for the call.",
  scorecard: { label: "Get free Scorecard", href: SCORECARD_URL },
  // What to read before the call. The logo is the way home.
  work: { label: "See our work", href: "/work" },
  services: { label: "How we work & pricing", href: "/services" },
  // Under this heading the page lists every published case study, then these links.
  waitHeading: "While you wait",
  waitLinks: [
    { label: "How we work", href: "/#process", target: "process" },
    { label: "Pricing", href: "/#pricing", target: "pricing" },
  ],
  offers: {
    "design-plus": {
      name: "Design+",
      calendly: DESIGN_PLUS_BOOKING_URL,
      prep: [
        "A link to your product, or the designs you have so far.",
        "What you want shipped in the next 90 days.",
        "Your dev setup: your own developers, or you need us to build it.",
      ],
    },
    "the-audit": {
      name: "The Audit",
      calendly: AUDIT_BOOKING_URL,
      prep: [
        "A link to your product or site.",
        "The one flow you want us to look at, like signup or onboarding.",
        "Where you think users drop off, and any numbers you have.",
      ],
    },
    "the-diagnostic": {
      name: "The Diagnostic",
      calendly: DIAGNOSTIC_BOOKING_URL,
      prep: [
        "A link to your product.",
        "The flow you most want fixed, like signup or onboarding.",
        "Any data you can share: funnel numbers, session recordings or user feedback.",
      ],
    },
    "the-design-partner": {
      name: "The Design Partner",
      calendly: DESIGN_PARTNER_BOOKING_URL,
      prep: [
        "A link to your product.",
        "What's on your roadmap for the next few months.",
        "How your team works today: who designs, who builds, and how often you ship.",
      ],
    },
    // The 30-min call: every general "Book a call".
    call: {
      name: "Intro call",
      calendly: BOOKING_URL,
      prep: [
        "A link to what you're building.",
        "Where it's stuck, or what you want to change first.",
        "Who else needs to be on the call to make a decision.",
      ],
    },
  },
};

/** /work index copy. */
export const workIndex = {
  eyebrow: "Work",
  title: "We only win when our clients do.",
  intro: "We've shipped for 10+ teams across fintech, health and ecommerce. Here are the ones we're proudest of.",
};

/** /services overview: services list, two offer cards, a pricing summary, and an FAQ subset. */
export const servicesPage = {
  eyebrow: "Services",
  title: services.headline,
  intro: services.intro,
  listHeading: "What we do",
  offersHeading: "Two ways to work with us",
  offers: [
    {
      name: "Design Partner",
      price: "From $8,000/mo",
      body: "Priced per proposal. An embedded senior product team.",
      cta: { label: "Learn about Design Partner", href: "/services/retainers" },
    },
    {
      name: "Activation Diagnostic",
      price: "$6,000",
      body: "Find where customers leak, then get the redesigned fix. Start with a free scorecard.",
      cta: { label: "Learn about the diagnostic", href: "/services/activation-diagnostic" },
    },
  ],
  faqHeading: "Questions about working with us",
  faqQuestions: [
    "How soon can you start?",
    "What if it isn't working?",
    "Can we pause our partnership?",
    "What do we need ready before starting?",
  ],
  faqItems() {
    return faq.items
      .filter((f) => this.faqQuestions.includes(f.q))
      .map((f) => ({ label: f.q, body: f.a }));
  },
};

/** /services/retainers: the one Design Partner retainer, priced per proposal. */
export const retainers = {
  eyebrow: "Retainers",
  title: "The Design Partner",
  intro: "Ongoing design and dev on an open roadmap, month to month.",
  tiers: [
    { name: "Design Partner", ...pricing.retainer },
  ],
};

/** /services/activation-diagnostic: overview that sends people to the diagnostic app. */
export const diagnostic = {
  eyebrow: "Activation Diagnostic",
  title: "Find the leak. Get the fix.",
  intro:
    "Most products lose people between sign-up and the first moment of value. We find exactly where, and redesign it.", // ⚠️ drafted
  tiers: pricing.offers.filter((o) => o.name !== "Build"),
  cta: { label: "Book a call", href: DIAGNOSTIC_BOOKING_URL },
  secondary: { label: "Get free Scorecard", href: SCORECARD_URL },
  // Carried over from the retired activation-diagnostic.sarisari.design page, on the
  // current ladder (4 weeks).
  deliverablesHeading: "What you get",
  deliverables: [
    {
      title: "Activation Scorecard",
      body: "A 0–100 score across ~11 UX dimensions, benchmarked against top performers in your vertical, with the top 5 friction areas.",
    },
    {
      title: "Annotated flow map",
      body: "Every screen in the flow, each drop-off risk marked and ranked by severity, with a recommendation for each.",
    },
    {
      title: "Redesigned prototype",
      body: "Your critical path redesigned in Figma, clickable: 5–8 screens from entry to the moment a user sees value.",
    },
    {
      title: "Validation guide",
      body: "How to test the prototype's assumptions with real users, so you see the numbers move instead of taking our word for it.",
    },
    {
      title: "90-day roadmap",
      body: "One page on what to do next, mapped to your activation metrics. Useful whether you work with us again or not.",
    },
  ],
  phasesHeading: "4 weeks, one flow",
  phases: [
    {
      when: "Week 1",
      title: "Diagnose",
      body: "A discovery call, then we walk your product as a new user, pull your data and benchmark you. You get the scorecard and flow map.",
    },
    {
      when: "Weeks 2–3",
      title: "Design",
      body: "One direction for the critical path, not ten. A mid-point check-in catches misalignment early. You get the prototype and its rationale.",
    },
    {
      when: "Week 4",
      title: "Deliver",
      body: "One round of feedback, then a results call: the diagnosis, the prototype and your 90-day roadmap.",
    },
  ],
  clockNote:
    "The clock starts once we have product access, analytics access (if you have it) and a point of contact.",
  fitHeading: "Is it a fit?",
  fit: {
    yes: {
      label: "Built for you if",
      items: [
        "You're a Seed to Series A startup that needs to show activation, not just signups.",
        "Your product is live, with real users moving through a real flow.",
        "Your users make decisions that take trust: sharing data, following a protocol, acting on an AI recommendation.",
        "You want proof a partner is worth it before a retainer or a design hire.",
      ],
    },
    no: {
      label: "Not the right fit if",
      items: [
        "You're pre-launch, with no users in the flow yet.",
        "You need production code or developer handoff. This is a diagnosis and a prototype, not a build.",
        "You want ten directions to choose from. We make one defensible call and show our work.",
      ],
    },
  },
};

/** /contact: Calendly is the primary path; the Say Hello form is the secondary. */
export const contact = {
  eyebrow: "Contact",
  title: "Let's talk about where growth is stalling.",
  intro: "Pick a time below, or send a note if you'd rather start by email.", // ⚠️ drafted
  bookingHeading: "Book a call",
  bookingEmbed: `${BOOKING_URL}?hide_gdpr_banner=1`,
  form: {
    heading: "Say hello",
    fields: { name: "Name", email: "Email", company: "Company (optional)", message: "Message" },
    submit: "Send",
    sending: "Sending…",
    success: "Thanks — we'll reply within one business day.", // ⚠️ confirm SLA
    fallbackError: `Something went wrong. Email us at ${CONTACT_EMAIL}.`,
  },
};

/**
 * /intro: the on-site booking page every general "Book a call" opens. The calendar is embedded
 * (components/CalendlyInline); `?offer=<slug>` picks an offer's calendar instead of the intro call.
 * Copy derived from the closing band and the thank-you prep list. ⚠️ founders may edit.
 */
export const intro = {
  meta: {
    title: "Book an intro call",
    description:
      "Book a 30-minute intro call with Sari Sari Design. Tell us what you’re building, or where it’s stuck, and we’ll tell you what we’d change first.",
  },
  /** Zach's headshot, above the eyebrow. */
  host: { name: "Zach Chaco", photo: "/team/zach-chaco.jpg" },
  eyebrow: "Book a 30-minute call with Zach",
  title: "Tell us what you’re building, or\u00a0where it’s stuck.",
  subhead: "We’ll help you map the right scope, timeline, and next steps.",
  expectHeading: "What to expect",
  expect: [
    {
      title: "Tell us what you’re building",
      body: "Where it’s stuck, or what you want to change first. A link to your product helps.",
    },
    {
      title: "We tell you what we’d change first",
      body: "You leave with our read on the highest-impact fix, whether or not you work with us.",
    },
    {
      title: "Decide if we’re the right team",
      body: "If it fits, we’ll propose the smallest engagement that fixes it: an Audit, a Diagnostic, or a retainer.",
    },
  ],
  proofHeading: "Teams we’ve worked with",
  fallbackLead: "Calendar not loading?",
  fallbackLink: "Open it in Calendly.",
  /** The whole fallback sentence, for tests and screen readers. */
  fallback: "Calendar not loading? Open it in Calendly.",
  loading: "Loading the calendar…",
  failed: "The calendar didn’t load. Use the link below to open it in Calendly.", // ⚠️ drafted
};

/**
 * Free lead-magnet page (`/scorecard-preview`): captures a lead and emails back
 * a personalized Activation Scorecard preview.
 */
export const scorecard = {
  eyebrow: "Free Activation Scorecard",
  // The packaged "report cover" shown beside the form.
  cover: {
    title: "Activation Scorecard",
    subhead: "A preview across 11 UX dimensions",
  },
  page: {
    meta: {
      // The root layout's title template appends the site suffix.
      title: "Free Activation Scorecard",
      description:
        "Get a free Activation Scorecard: the top 5 points of friction keeping users from converting on your landing page, scored across 11 UX dimensions and emailed within minutes.",
    },
  },
  headline: "The top 5 points keeping your users from converting",
  body: [
    "This free tool identifies the top 5 points of friction on your landing page that keep users from converting: the friction standing between them and the “a-ha” moment in your product. Remove it, and more users reach the moment your product proves its worth.",
    "The score is backed by the latest UX research across 11 dimensions, the same techniques we use to help growth-stage companies convert, activate, and retain more users.",
    "Fill out the form and we'll email your personalized Activation Scorecard within minutes. Free.",
  ],
  form: {
    submitLabel: "Get your free Activation Scorecard",
    fields: {
      name: "Name",
      company: "Company",
      email: "Work email",
      stage: "Funding stage",
      url: "Company website, landing page, or product page",
    },
    urlPlaceholder: "https://",
    stageOptions: [
      "Pre-seed",
      "Seed",
      "Series A",
      "Series B",
      "Series C+",
      "Bootstrapped / Other",
    ],
  },
  confirmation: {
    headline: "Your scorecard is on its way.",
    body: "We're analyzing your page now. Check your inbox in a few minutes for your personalized Activation Scorecard: the top 5 points of friction keeping users from converting, and how to fix them.",
    bookPrompt: "Want to talk it through sooner?",
  },
  duplicate: {
    headline: "You've already got one on the way.",
    body: "We've already sent an Activation Scorecard to this email. Check your inbox (and spam), or book a call and we'll walk through it together.",
    bookPrompt: "Rather talk it through?",
  },
  error: {
    headline: "Something went wrong.",
    body: "We couldn't submit your request just now. Please try again. If it keeps happening, email us and we'll sort it out.",
    retryLabel: "Try again",
  },
  bookLabel: "Book an intro call",
  legal: {
    entity: "Sari Sari Design LLC",
    privacyHref: "/privacy",
    termsHref: "/terms",
    note: "By submitting, you agree to our",
  },
} as const;
