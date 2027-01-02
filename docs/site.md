# Product page (runlumi.app/verify)

The production page is `landing/src/pages/index.astro`. Static assets live in
`landing/public/`. The CLI runs without analytics. The website loads the
[disclosed analytics script](TELEMETRY.md).

Five static guide routes are generated from `landing/src/guides.mjs`, the raw
content imports in `landing/src/guide-content.mjs`, and the HTML files in
`landing/src/guide-content/` by `landing/src/pages/[slug].astro`. The source
list drives the home-page cards, `/verify/llms.txt`, the sitemap, and the
compatibility build. Current routes:

- `/verify/claude-code-guardrails/`
- `/verify/vitest-mutation-testing/`
- `/verify/stryker-alternative/`
- `/verify/hono-5636-regression/`
- `/verify/ci-test-integrity/`

Keep the landing copy aligned with README, `docs/messaging.md`, language tiers,
and the roadmap. Keyword volume and ranking are unmeasured; do not add traffic,
conversion, speed, or detection claims without evidence.

## Test a page change

Use Node.js 24 as in CI. From the repository root, run

```sh
npm ci --prefix landing
npm run build --prefix landing
npm run site:build
npm test
```

Astro writes the production build to `landing/dist/`. The separate static
template in `site/index.html` builds to `dist/` for compatibility tests.
Keep both pages, their stylesheets and the README first review in sync.
Check line wrapping at phone widths and follow both hero links.

## Deployment

The [site workflow](../.github/workflows/deploy-site.yml) validates the Astro
build and runs Wrangler in dry-run mode on pull requests. Production uses
`wrangler.toml` and the assets in `landing/dist/`. After deployment check
[the page](https://runlumi.app/verify/), the path without a trailing slash,
the 404 page and response headers.

## Design

Colour, the Geist font, focus ring, radii and elevation come from `site/lumi-tokens.css`, which is identical in every Lumi site (the canonical colour contract, light only). The Lumi mark is `site/lumi-logo.svg`. Layout and components are this site's own. Fonts are self-hosted under `site/fonts/` (SIL OFL).

## Keeping it honest

The "Implemented" and "Not established" lists mirror README and ROADMAP. Update them in the same change whenever either file changes status, and never add adoption, accuracy or performance claims without a recorded measurement.
