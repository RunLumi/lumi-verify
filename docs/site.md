# Product page (runlumi.app/verify)

A single static page, no JavaScript, no external requests. Source is in `site/`; `npm run site:build` writes it to `dist/` (git-ignored).

- `site/index.html` and `site/404.html` are templates. `{{VERSION}}` comes from `package.json`; the origin, base path and repository URL are constants in `site/build.mjs`.
- `site/build.mjs` also writes the `_headers` file (strict CSP, no inline code).
- `wrangler.toml` serves `dist/` as Workers static assets under `base_path = "/verify"` on routes `runlumi.app/verify` and `runlumi.app/verify/*`. These are more specific than the main site's `runlumi.app/*` route.
- `test/site.test.mjs` checks the output (canonical URL, base-path links, CSP-safe markup, no unestablished claims).

## Deploy

Needs a Wrangler release that supports `assets.base_path` (4.148.0 is what the sibling projects pin) and a logged-in Cloudflare account that owns the `runlumi.app` zone.

```sh
npm run site:build
wrangler deploy
```

Then check `https://runlumi.app/verify/`, `https://runlumi.app/verify` (exact path), `https://runlumi.app/verify/nope` (expects the 404 page) and the response headers.

## Design

Colour, the Geist font, focus ring, radii and elevation come from `site/lumi-tokens.css`, which is identical in every Lumi site (the canonical colour contract, light only). The Lumi mark is `site/lumi-logo.svg`. Layout and components are this site's own. Fonts are self-hosted under `site/fonts/` (SIL OFL).

## Keeping it honest

The "Implemented" and "Not established" lists mirror README and ROADMAP. Update them in the same change whenever either file changes status, and never add adoption, accuracy or performance claims without a recorded measurement.
