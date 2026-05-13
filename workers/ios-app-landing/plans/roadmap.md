# Roadmap

## Now

- Template scaffold complete: header, hero with silhouette text-clip,
  stub legal pages, 404, dark mode, self-hosted fonts (Inter +
  Newsreader).

## Next (per-instance, when adapting the template)

- **Replace `phone-mockup.png` before any commercial use.** The shipped
  render is from [Mockuuups Studio](https://mockuuups.studio) under a
  non-commercial licence (per the file's XMP metadata) — production
  deployments need a licensed render from Mockuuups or another mockup
  provider. After swapping, regenerate `phone-mockup-mask.png` so the
  headline silhouette clip continues to align:
  `magick phone-mockup.png -fill white -colorize 100 phone-mockup-mask.png`.
- Swap the seed copy: headline, subtitle, "Download Now" href target,
  and the Bluesky link href (currently `#`).
- Replace the remaining seed assets in `public/`: `logo.svg` (kept in
  sync with the inline header SVG) and the rasterised `favicon-*.png`
  set.
- Replace the placeholder copy in `/about` with your app's real story.
- Add a `route` block to `wrangler.jsonc` once the destination domain
  is known.
- Compress the hero image — convert to optimised WebP/AVIF or use
  Astro's `<Image />` component with the Cloudflare image binding.

## Later (template-level improvements)

- Add `astro-sitemap` and `astro-robots-txt` once SEO matters; both are
  intentionally omitted to keep v1 dep-light.
- OG image generation (mirror `workers/site`'s `@cf-wasm/og` setup)
  once there's per-page content worth previewing.
- Consider a manual theme toggle (override `prefers-color-scheme`) if
  product feedback wants user control rather than OS-driven only.

## Open questions

- Should the template ship with the current seed mockup (recognisable
  composition, demonstrates the silhouette clip) or with truly blank
  placeholders (`{{App Name}}`, generic mockup) so adopters don't
  inherit a non-commercial licence? Current choice is seeded.
- Does the Bluesky link belong in the footer too, or is header-only enough?
- The silhouette mask approach assumes the mockup composition stays
  similar (subject anchored bottom-right of the viewport at md+). If a
  drop-in replacement uses a very different composition, the
  `hero-text-clip` background-position values may need to be retuned.
