# CLAUDE.md — shift-hackathon.com (Astro app)

The active site: hand-written Astro + React. The old Framer-export approach (`Layout.tsx`,
`lib/framer.ts`, `src/framer/`, per-page `.tsx` routes, `<Page>Body.tsx` wrappers) has been
fully removed.


## Development

```bash
npm run dev          # astro dev — http://localhost:4324 (port set in astro.config.mjs)
npm run build        # astro build → dist/
npm run typecheck    # astro check
npm run lint         # eslint src        (lint:fix to autofix)
npm run format       # prettier --write src   (format:check to verify)
npm run check        # lint + typecheck + build — pre-push gate
npm run test:visual  # Playwright visual tests (tests/visual.spec.ts)
```

## Architecture

```
src/
├── layouts/
│   └── Layout.astro       # shared <head> (GTM, gtag, PostHog, og/twitter, JSON-LD @graph); renders <Nav> / <slot> / <Footer>
│                          # props: title, description (defaults to site.ts), canonical, ogImage,
│                          #        faqItems (→ FAQPage), noindex (→ robots noindex), jsonLd (extra schema nodes),
│                          #        preloadImage (root-relative path to the page's LCP image, → <link rel=preload fetchpriority=high>)
├── pages/                 # one .astro per route (Astro file-based routing)
│   ├── index.astro        # imports section components into <main>: hero client:load, below-fold sections client:visible
│   ├── intervenants/[slug].astro  # dynamic speaker pages (getStaticPaths over SPEAKERS), SSR HTML + Person schema
│   ├── llms.txt.ts        # prerendered endpoint → /llms.txt, generated from edition/site/pricing/speakers/faq data
│   └── (concept, agenda, intervenants, 404 — same pattern)
├── components/
│   ├── Nav.tsx Footer.tsx Reveal.tsx   # site-wide components
│   ├── shared/            # cross-page sections: CTASection.tsx, Faq.tsx
│   └── <page>/            # per-page section components: index/ concept/ agenda/ intervenants/
├── lib/
│   ├── seo.ts             # JSON-LD builders (Organization, WebSite, Event, BreadcrumbList, Person, ItemList, FAQPage) + slugify()/speakerSlug() — logic lives here, NOT in data/
│   └── analytics.ts       # capture() — thin, safe-no-op wrapper around window.posthog.capture(); components call this, never window.posthog directly (see Tracking)
├── data/                  # all copy/content lives here (no logic, no hardcoding in components)
│   ├── edition.ts         # core facts: year, monthNumber, dates, ticket URLs, agenda days, dominantColor*, SOCIAL_LINKS (fill in), VENUE (fill in address)
│   ├── edition_*.ts       # per-section edition content: complices, partners, pricing, schedule, speakers (Speaker type: name/roles/img + optional slug/bio/talk/company/links)
│   ├── site.ts            # SITE_URL (single source — astro.config imports it), canonicalFor(), PAGE_META (per-page SEO), DEFAULT_META_DESCRIPTION, CTA_LABELS (wording unique des boutons « Je suis chaud »)
│   ├── team.ts            # ORGA_TEAM (organising team)
│   ├── testimonials.ts faq.ts videos.ts   # TESTIMONIALS, FAQ_ITEMS, video embeds
└── styles/                # hand-written CSS (see Styling)
public/                    # robots.txt (AI crawlers allowed + sitemap ref), manifest.json (llms.txt is a generated route, see pages/llms.txt.ts)
public/assets/images/      # organized by type (named files, not Framer hashes):
├── hero/                  # brand logo + per-page hero visuals
├── speakers/ team/        # profile pictures (filename = person's real name)
├── testimonials/          # testimonial profile pictures
├── sponsors/              # partner & sponsor logos (logo-<brand>.png)
├── features/ projects/ gallery/   # concept illustrations, project examples, venue photos
└── og-image.png, cover-2026.jpg   # site-wide meta images (root)
```

### Key patterns

- Pages are `.astro` only (file-based routing). Each page imports its section components into
  `<main>` — there is no wrapper `Body` component. The hero hydrates with `client:load`; sections
  below the fold use `client:visible` to defer their React + `motion` JS until scrolled into view.
- `Layout.astro` owns the shared `<head>` and renders `<Nav client:load />` before the page
  `<slot />` and a static `<Footer />` after (the Footer is stateless — a `mailto:` link, no form —
  so it ships no JS). **Do not add Nav/Footer per page** — they come only from the layout.
- Section components are real React (`.tsx`) with inline styles and `motion`/`Reveal` animations.
  They need a client directive to hydrate; `Reveal`'s `initial={{ opacity: 0 }}` only animates once
  hydrated, and `client:visible` preserves that on scroll while deferring the JS. Animations are
  gated by `useReducedMotion()` so they freeze when the user prefers reduced motion.
- A section reused on more than one page goes in `components/shared/` (e.g. `Faq`, `CTASection`);
  page-specific sections live in `components/<page>/`.
- The faint full-bleed background behind every page hero is the shared `.hero__bg` CSS class
  (`styles/hero.css`) — a `<div className="hero__bg" aria-hidden="true" />` using a CSS
  `background-image`, not an `<img>`. Keep it that way: an `<img>` there gets picked up by Lighthouse
  as the LCP element (it was, before this was fixed) even though it's a decorative, low-opacity
  background — a CSS background is never an LCP candidate. The actual hero photo (`home-hero.webp`,
  `concept-hero.webp`, …) is the real LCP element and should keep `fetchpriority="high"` plus a
  matching `preloadImage` passed to `<Layout>`.
- Copy/content lives in `src/data/` modules, never inline in components. Years derive from
  `EDITION.year` / `EDITION.nextYear`.
- SEO meta is centralised: each `.astro` page reads `PAGE_META.<page>` from `site.ts` for its
  `title` / `description` and builds its canonical with `canonicalFor(path)`. The base URL lives
  once as `SITE_URL` in `site.ts` — `astro.config.mjs` imports it for `site:` (don't hardcode it).
- Structured data (JSON-LD): `Layout.astro` always injects `Organization` + `WebSite` (site-wide)
  and renders one `<script type="application/ld+json">` containing a `@graph`. Pages add their own
  schema nodes through the `jsonLd` prop (e.g. `eventSchema()` on `/` and `/agenda`,
  `breadcrumbSchema([...])`, `speakerListSchema()`, `personSchema(speaker)`) and their FAQ through
  `faqItems`. All builders are pure functions in `src/lib/seo.ts` — add new schema there, never in
  `data/`. Speaker URLs use `speakerSlug()` (stable, accent-free); `/intervenants/[slug]` pages stay
  `noindex` until a `bio` is added to the speaker (anti-thin-content guard).
- To enable richer social/SEO: fill `SOCIAL_LINKS` (→ `twitter:site` + Organization `sameAs`) and
  `VENUE` address (→ Event `Place`/`geo`) in `data/edition.ts`; add `bio`/`links`/`talk` per speaker
  in `edition_speakers.ts` to unlock speaker-page indexing.

## Styling

Plain hand-written CSS — **no CSS framework**. Tailwind was removed (it was wired in but
no utility classes were ever used). Do not reintroduce it; add styles to the appropriate
`src/styles/*.css` file using the existing BEM convention (e.g. `hero__container`, `cta-primary`).

CSS lives in `src/styles/`, all imported via `layouts/Layout.astro` — which imports `fonts.css`
then `global.css` (`global.css` `@import`s the rest):

- `fonts.css`    — local `@font-face` for all site fonts (Agrandir + self-hosted Oxanium/Dela Gothic
  One/Barlow woff2 in `public/fonts/`), imported in `Layout.astro` before `global.css`. No Google
  Fonts `<link>` — fonts were migrated off `fonts.googleapis.com` to remove a render-blocking
  cross-origin request; only the weights actually referenced in `src/` are shipped (e.g. Barlow ships
  400/700 only).
- `global.css`   — `@import`s `tokens.css` / `hero.css` / `intro.css` / `sections.css` / `nav.css` + a **basic reset** (replaces the former Tailwind Preflight). `html, body` use `overflow-x: clip` as an anti-horizontal-scroll guard; full-height uses `100dvh` (not `100vh`).
- `tokens.css`   — CSS variables (brand colors, fonts) + reusable classes (`.container`, `.section-title`, `.cta-primary`). `--color-lime` / `--color-lime-shadow` (the edition's dominant color) are **not** hardcoded here — they're injected at runtime on `<html>` by `Layout.astro` from `EDITION.dominantColor` / `EDITION.dominantColorShadow`, so the dominant color has a single source (`data/edition.ts`). Display/heading font-size tokens (`--fs-hero-title`, `--fs-h2`, `--fs-topic-title`, `--fs-lieu-badge`) use `clamp()` for fluid scaling; their `--lh-*` line-heights are unitless ratios so they scale with the font.
- `hero.css` / `intro.css` / `sections.css` — per-section layout & styling
- `nav.css`      — site nav bar + mobile burger drawer (`.site-nav`, `.site-nav__links`, `.site-nav__burger`, `.site-nav__drawer`).

Many components also use inline `style={{}}` objects (`Nav.tsx`, `Footer.tsx`, and most section
components) — the two styling approaches coexist. `global.css` also exposes a `.visually-hidden`
utility for accessible-but-offscreen section headings and a global `:focus-visible` ring.

**Responsive** — the site is desktop-first with `max-width` media-query breakpoints at **1024px**
(tablet: grids 5→3, 3→2 cols), **768px** (mobile: single column, burger nav appears, paddings
shrink) and **480px/600px** (small-phone tweaks). Because inline `style` objects beat stylesheet
rules, layout-critical inline props (fixed widths, `gridTemplateColumns`, large paddings) were moved
into BEM classes that reproduce the desktop values, so media queries can override them without
`!important` and the desktop render is unchanged. Notable responsive classes: `.schedule__row`
(agenda table → stacked cards), `.feature-row(--reverse)` (concept rows stack), `.concept-hero__grid`,
`.pricing__grid` / `.pricing__card--featured`, `.footer__grid`, `.hero-deco` (decorations hidden on
mobile). `Nav.tsx` renders a `useState`-driven burger drawer (`motion` + `AnimatePresence`, gated by
`useReducedMotion`, Esc-to-close, body-scroll lock) shown below 768px.

## Linting & Formatting

ESLint (`eslint.config.js`) lints `src`; Prettier formats `src` (no config file — defaults +
`prettier-plugin-astro`).

## Testing

Playwright visual regression only: spec in `tests/visual.spec.ts`, config in `playwright.config.ts`.
Run with `npm run test:visual`.

## Dev gotchas

- `astro.config.mjs` sets `vite.resolve.dedupe: ['react','react-dom']` + `optimizeDeps.include` for
  React/JSX runtimes and `motion`. Required: without it, `motion` pulls a second React copy →
  "Invalid hook call / more than one copy of React".
- After moving/renaming many files while `npm run dev` is running, the Vite dep cache desyncs
  (symptoms: `Outdated Optimize Dep`, `jsxDEV is not a function`). Fix: stop dev, `rm -rf
  node_modules/.vite`, restart, then hard-refresh the browser.

## Deployment

Cloudflare Workers Builds (Worker `shift-hackathon-com`), deploy command `npx cf deploy`. The site uses the
`@astrojs/cloudflare` adapter with `cloudflare.config.ts`; never add a `wrangler.jsonc`.
`scripts/copy-assets.mjs`, chained in `npm run build`, copies the adapter output from `.cloudflare/output/`
into `dist/`.

The `SITE_URL` build variable overrides the public URL (default `DEFAULT_SITE_URL` in `data/site.ts`).

`cloudflare.config.ts` serves clean URLs without a trailing slash. `@astrojs/sitemap` emits `sitemap-index.xml` at build (relies on `site:`
in `astro.config.mjs`; home priority bumped to 1.0 via `serialize`). `pages/robots.txt.ts` references
the sitemap and allows AI crawlers; `/llms.txt` is generated by `pages/llms.txt.ts` from the data
modules (stays in sync with dates/pricing/speakers/FAQ) and is linked from `<head>` via
`<link rel="alternate" type="text/plain">` in `Layout.astro`. `public/_redirects`
keeps 301 redirects from the old `/<page>-2026` URLs (`/agenda-2026`, `/concept-2026`,
`/intervenants-2026`) to their clean equivalents. `public/_headers` sets the security headers and a
1-year immutable `Cache-Control` on `/assets/*` and `/fonts/*` (unhashed paths).

## Tracking

Three tools, all wired in `Layout.astro`:

- **GTM** (`GTM-NQ2DKKPD`) and **gtag/GA4** (`G-8YSXEY6Y5W`) — hardcoded IDs, always on.
- **PostHog** — array-loader snippet (not the `posthog-js` npm package, so it adds no weight to the
  Astro/Vite bundle). Loads only when `import.meta.env.PROD` is true **and** `PUBLIC_POSTHOG_KEY` is
  set — i.e. never in `astro dev`, and only in builds where that variable is defined. Both
  `api_host` and `ui_host` point at the `hogpost.naomakers.com` reverse proxy in front of PostHog
  Cloud (avoids ad-blockers); the proxy must relay `/e/`, `/i/*`, `/static/*`, `/decide` and
  `/flags`, not just event ingestion, or the loader itself fails to fetch.
  - **Token**: `PUBLIC_POSTHOG_KEY`, a Cloudflare build variable (Worker → Settings → Build). Keep it
    out of preview builds: `import.meta.env.PROD` is also true for them.
  - **Init options**: `autocapture: true`, `capture_pageview: true`, `capture_pageleave: true`,
    `persistence: 'cookie'`.
  - **Super properties** (via `posthog.register`, re-applied on every page load): `site:
    'shift-hackathon.com'`, `edition_year: EDITION.year`.
  - **Custom events** — `object_verb` snake_case, sent through `capture()` in `lib/analytics.ts`
    (never call `window.posthog` directly from a component):

    | Event | Properties | Fired from |
    |---|---|---|
    | `cta_clicked` | `cta_location` (`nav_desktop`, `nav_drawer`, `cta_section`, `concept_hero`, `pricing` + `pricing_tier`, `banner`, `index_hero`, `speakers_hero`, `agenda_hero`) | the 8 anchors reading `JE_SUIS_CHAUD_URL` |
    | `sponsor_link_clicked` | `sponsor`, `sponsor_url` | `components/index/Partners.tsx` |
    | `faq_opened` | `faq_index`, `faq_question` | `components/shared/Faq.tsx` (on open only, not on close) |

  - **Privacy note**: cookie persistence + autocapture doesn't meet CNIL's consent-exemption
    criteria — same posture GTM/GA4 already have today, unchanged by this addition. No consent
    banner has been added (it would also break the Playwright visual baselines).
