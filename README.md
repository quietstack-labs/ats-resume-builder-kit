# ATS Resume Builder

💼 **Packaged on Gumroad:** [ATS Resume Builder & JD Keyword Scorer Kit ($15)](https://playmaster72.gumroad.com/l/ats-resume-builder-kit) — one-click packaged download that supports continued development.


A clean, ATS-safe resume builder that runs in your browser. Paste a job description and get a **live keyword match score**: it shows which of the job's keywords your resume covers and which are missing. Export a text-based PDF in one click. Nothing is uploaded and you don't need an account.

**Live app:** https://quietstack-labs.github.io/ats-resume-builder-kit/

## Features

- **Single-column (safest for ATS) and two-column layouts.** Both keep content in reading order, so a parser reads it correctly.
- **Job Description Keyword Match Scorer:** weighted keywords with multi-word skills ("sales enablement", "A/B testing"), synonyms (AWS ↔ Amazon Web Services, JS ↔ JavaScript, k8s ↔ Kubernetes), inflection matching (managed ↔ managing) and whole-word matching (so "Java" doesn't match "JavaScript")
- **ATS check:** missing contact details, bullets without numbers, weak openers like "Responsible for", overlong bullets, missing dates, decorative symbols, too few skills, length
- **Download PDF** through the browser's print dialog. It's text-based and A4/Letter friendly, and the file name defaults to `Name - Resume`.
- **Save / Load JSON**, compatible with [JSON Resume](https://jsonresume.org) imports
- **Copy as text** for application forms that make you paste
- **3 cover letter templates** (Classic, Story-led for career switchers, Concise for remote and startup roles). They fill automatically from your resume and the job match.
- Autosaves in your browser. Works offline. No dependencies and no build step.

## Run it

Open `index.html`. To host it, push the folder to GitHub Pages, Netlify or Cloudflare Pages.

## Tests

```
npm test
```

Node 18+ runs 17 unit tests covering the tokenizer, stemmer, keyword extraction, synonym matching, scoring, resume JSON parsing (including the JSON Resume format), save/load round trips, plain-text order, ATS checks and cover letter filling.

## Files

- `index.html`, `styles.css`, `app.js`: the app
- `core.js`: matcher, parser, ATS checks and cover letters as pure functions (works in Node and the browser)
- `config.js`: brand name and buy link
- `pro/` (Pro pack only): 5 role-specific example resumes, a 7-letter cover letter pack with follow-up emails, and an ATS guide

## Privacy

Your resume and the job descriptions stay in your browser's local storage. The app makes no network requests.
