# Vrindopnishad Official Landing Page — Built with Blood v0.0.27

A pure **Blood** (`anomalyco/blood` v0.0.27) static site generator, catalog validator, and Ashtayama schedule CLI that compiles to a native macOS arm64 binary and emits the official **22-route** zero-dependency, WebP-backed, light/dark **https://vrindopnishad.in/** landing platform (`vrindopnishad-official` on Cloudflare Pages, separate from `the-vrinda`).

## Structure

- [package.blood](file:///Users/sakhi/code/vrindopnisad/blood-landing/package.blood) — Package manifest (`vrindopnishad_landing`)
- [html.blood](file:///Users/sakhi/code/vrindopnisad/blood-landing/html.blood) — Pure Blood XSS HTML escaper, JSON script-safe escaper, and safe URL allowlist
- [models.blood](file:///Users/sakhi/code/vrindopnisad/blood-landing/models.blood) — Typed domain structs (`HeroSlide`, `Portal`, `PraharWatch`, `GranthaEntry`, `DarshanPlate`) and invariant validators
- [data.blood](file:///Users/sakhi/code/vrindopnisad/blood-landing/data.blood) — Verified catalog metrics (`53,315+` verses, `29` collections, `128` saints, `8` watches), 6 active official portals (`bhav`, `path`, `din`, `pic`, `to`, `eat`), and authentic canonical verses
- [styles.blood](file:///Users/sakhi/code/vrindopnisad/blood-landing/styles.blood) — Light/dark CSS variables (`html.dark`), concentric nested radii, sliding active pills, zero GPU blur, zero hover `translateY`, reduced-motion support
- [client_js.blood](file:///Users/sakhi/code/vrindopnisad/blood-landing/client_js.blood) — Lenis-grade smooth scroll, 2-pass WebGL curved-glass optics, 1:1 draggable Ashtayama rotary wheel, 14 crisp Sakhi & Sakha guides, one-time terminal intro, and inline spinners (`aria-busy="true"`) inside `try/finally`
- [render.blood](file:///Users/sakhi/code/vrindopnisad/blood-landing/render.blood) — Homepage HTML + JSON-LD (`Organization`, `WebSite`, `WebPage`) + JSON manifest renderer
- [subpages.blood](file:///Users/sakhi/code/vrindopnisad/blood-landing/subpages.blood) — Shared official menu, 4-column footer, and all 21 official routes (`/about/`, `/services/`, `/privacy/`, `/terms/`, `/editorial-policy/`, `/sources/`, `/faq/`, `/contact/`, `/work/`, 8 `/work/<slug>/`, `/resources/`, `/playground/`) with canonical SEO & JSON-LD (`BreadcrumbList`, `FAQPage`)
- [main.blood](file:///Users/sakhi/code/vrindopnisad/blood-landing/main.blood) — Typed-effect CLI (`needs { std.sys.Fs, std.sys.Stdio }`) and 5 built-in `test` verification blocks

## Production Build & Deploy (`$0` Cloudflare Pages CLI)

```bash
export PATH="$HOME/.blood/bin:$PATH"
cd /Users/sakhi/code/vrindopnisad/blood-landing

blood check && blood test --show-output && blood build -o bin/vrindopnishad-blood
./bin/vrindopnishad-blood dist
cp public/_headers.prod dist/_headers && cp public/_redirects dist/_redirects
cp public/robots.txt public/sitemap.xml public/sitemap-main.xml public/llms.txt public/site.webmanifest public/e3d4891bca7f4a0889c2510b14798e94.txt public/favicon.svg public/favicon-48x48.png public/favicon-96x96.png public/apple-touch-icon.png public/android-chrome-192x192.png public/android-chrome-512x512.png dist/
cp -R public/assets/* dist/assets/
CI=true npx wrangler pages deploy dist --project-name vrindopnishad-official --branch main --commit-dirty=true
```
