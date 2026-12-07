# Arka Patra — Portfolio

A static portfolio for Arka Patra, a cybersecurity student and developer from Kolkata, India. Plain HTML, CSS and JavaScript — no frameworks, no build step.

The interface follows the page-by-page design in `DESIGN.md`: a pine home page, brutalist Work / About / Certificates pages and a pine-and-lime Contact page. Each page has one fixed look — there is no dark mode and no theme switch.

## Pages

- [Home](index.html) — hero with the WebGL portrait field, selected work showcase, a read-only demo shell, the certificate portion (internship + Deloitte) and an about/contact pair
- [Work](projects.html) — featured UniBridge, the six-row project ledger, three case studies with interactive architecture maps and a live GitHub activity feed
- [About](about.html) — hero, marquee strip, profile and record, the working skills matrix with related-builds readout and highlighted projects, technical skills ledger, the currently-exploring notes and the five-level journey timeline
- [Certificates](certificates.html) — the Thiranex internship certificate first, the Deloitte cyber job simulation second, then eight more credentials
- [Contact](contact.html) — availability indicator, copy-email card, direct links and a validated message form

## Design system

- **Home / Contact:** pine `#0F2A22` and `#1E3A30`, clay `#D98B5F` on Home, lime `#D5F87A` on Contact.
- **Work / About / Certificates:** stone `#E4E2DD`, black `#0B0B0B` nav band and ledger strips.
- **Type:** Arial for headings and body, Courier New for wordmark, labels and ledger metadata, Georgia for display headings, Calibri and Cambria on Contact. System fonts only.
- Capsule buttons, square-cornered panels and ledgers, no shadows, gradients or glass. One stylesheet (`assets/css/site.css`) and one deferred script (`assets/site.js`).

## Run locally

```bash
python -m http.server 8000
```

Then open <http://localhost:8000>.

## Performance notes

- One stylesheet and one deferred script for the whole site, plus the Home-only particle field; no libraries, no web fonts requested from a third party.
- Motion is transform/opacity only and disabled for `prefers-reduced-motion`; the particle field picks its point count from device memory, core count and width, and stops requesting frames when the field is at rest.
- The GitHub feed is two public API reads on the Work page, drawn with text nodes only, aborted after 8s and replaced by a sentence plus the profile link when the API cannot answer. No key and no storage; the demo shell on Home makes no network calls at all.
- Images are WebP, served at their display size, and the certificate preview and portrait are sized in the markup to avoid layout shift.

## Project structure

```
index.html               Home (pine hero, work, shell, certificates, about/contact)
projects.html            Work
about.html               Profile, skills matrix, technical ledger, exploring, journey
certificates.html        Internship and Deloitte credentials plus the vault
contact.html             Direct links and message form

assets/css/site.css      Tokens per page palette, components, layouts, motion, responsive rules
assets/site.js           Mobile menu, skill readout, nav indicator, magnetic buttons,
                         image parallax, footer progress, page fade, contact form,
                         copy-email, demo shell, case-study tabs, architecture
                         maps, GitHub feed
assets/hero-particles.js WebGL portrait particle field (Home only)
assets/arka-patra.webp   Portrait
assets/cert-thiranex-preview.webp
                         Thiranex certificate preview
assets/unibridge-preview.webp
                         UniBridge showcase plate screenshot
assets/url-scanner-preview.webp
                         URL Scanner showcase plate screenshot
assets/favicon.svg       Wordmark mark
assets/Arka_Patra_CV2.pdf
                         Downloadable résumé
assets/cert-*.pdf        Credential documents
assets/Thiranex_Certificate_Arka_Patra_THX-AUG0426-563.pdf
```

## Links

- [GitHub](https://github.com/arkap1502)
- [LinkedIn](https://www.linkedin.com/in/arka-patra-579110422/)
- [Email](mailto:arkap1502@gmail.com)

## License

MIT — see [LICENSE](LICENSE).
