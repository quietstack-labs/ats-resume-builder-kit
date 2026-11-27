/* ATS Resume Builder core: keyword extraction and matching, resume JSON parsing, ATS checks, cover letters.
   Pure functions with no dependencies. Works in the browser (window.ResumeCore) and in Node (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ResumeCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STOP = new Set(('a an and are as at be been being but by can could did do does for from had has have he her his how i if in into is it its ' +
    'just may me more most must my no not of on or our out over she should so some such than that the their them then there these they this ' +
    'those through to too under up us very was we were what when where which while who whom why will with within would you your yours ' +
    'about above across after again against all also am any because before below between both during each few further here itself ' +
    'only other own same until via etc per including include includes ability able strong excellent good great well new using use used ' +
    'work working works job role position candidate candidates ideal looking join team company help helps make makes plus preferred ' +
    'required requirements requirement responsibilities responsibility qualifications qualification year years experience experienced ' +
    'skills skill knowledge understanding opportunity apply applicants benefits salary equal employer status related relevant across ' +
    'day days time based least one two three four five like want wants need needs every everything someone something ensure hiring hire seeking').split(/\s+/));

  /** Known multi-word skills and terms that should be matched as one keyword. */
  const PHRASES = ['machine learning', 'deep learning', 'data analysis', 'data science', 'data visualization', 'project management',
    'product management', 'stakeholder management', 'customer success', 'customer service', 'account management', 'business development',
    'digital marketing', 'content marketing', 'social media', 'email marketing', 'search engine optimization', 'google analytics',
    'google ads', 'paid social', 'a/b testing', 'user research', 'user experience', 'ux design', 'ui design', 'graphic design',
    'front end', 'back end', 'full stack', 'rest api', 'rest apis', 'unit testing', 'test automation', 'continuous integration',
    'version control', 'cloud computing', 'amazon web services', 'google cloud', 'microsoft excel', 'microsoft office', 'power bi',
    'financial modeling', 'financial analysis', 'supply chain', 'sales operations', 'lead generation', 'cross functional',
    'cross-functional', 'problem solving', 'written communication', 'verbal communication', 'time management', 'agile methodology',
    'sales enablement', 'competitive intelligence', 'product marketing', 'growth marketing', 'performance marketing', 'natural language processing', 'computer vision', 'large language models', 'prompt engineering', 'react native', 'node.js',
    'next.js', 'vue.js', 'ruby on rails', 'spring boot', 'quality assurance', 'technical support', 'help desk', 'risk management',
    'change management', 'budget management', 'people management', 'team leadership', 'public speaking', 'event planning'];

  const SYNONYMS = { js: 'javascript', ts: 'typescript', k8s: 'kubernetes', aws: 'amazon web services', gcp: 'google cloud', ml: 'machine learning',
    nlp: 'natural language processing', seo: 'search engine optimization', ux: 'user experience', 'ci/cd': 'continuous integration',
    llm: 'large language models', llms: 'large language models', crm: 'crm', postgres: 'postgresql', 'cross-functional': 'cross functional' };

  /** Lowercase, keep tech tokens like c++, c#, .net, node.js, ci/cd; split everything else on non-word characters. */
  function tokenize(text) {
    const s = String(text || '').toLowerCase().replace(/[‘’]/g, "'").replace(/[–—]/g, ' ');
    const out = [];
    const re = /[a-z0-9][a-z0-9+#]*(?:[./-][a-z0-9+#]+)*|\.[a-z][a-z0-9]*/g;
    let m;
    while ((m = re.exec(s))) {
      let t = m[0].replace(/[.\-/]+$/, '');
      if (t === '') continue;
      out.push(t);
    }
    return out;
  }

  /** Light stemmer: plural and common verb endings, so "managed" matches "managing" and "APIs" matches "API". */
  function stem(w) {
    if (w.length <= 3 || /[^a-z]/.test(w)) return w;
    return w.replace(/(ies)$/, 'y').replace(/(ing|ed|es|s)$/, '').replace(/(.)\1$/, '$1').replace(/(...)e$/, '$1') || w;
  }
  const stemPhrase = p => p.split(' ').map(stem).join(' ');

  function normalize(text) {
    // Expand synonyms in place so "AWS" in a resume matches "Amazon Web Services" in a job description and vice versa.
    return tokenize(text).map(t => SYNONYMS[t] || t).join(' ');
  }

  /**
   * Extract weighted keywords from a job description.
   * Returns [{ term, weight, count }] sorted by weight. Phrases and repeated terms score higher.
   */
  function extractKeywords(jd, opts = {}) {
    const limit = opts.limit || 30;
    const text = ' ' + normalize(jd) + ' ';
    const tokens = text.trim().split(' ').filter(Boolean);
    const counts = new Map();
    const add = (term, w) => { const e = counts.get(term) || { term, weight: 0, count: 0 }; e.count++; e.weight += w; counts.set(term, e); };

    const phraseHits = new Set();
    for (const norm of new Set(PHRASES.map(normalize))) {
      let idx = text.indexOf(' ' + norm + ' ');
      while (idx !== -1) { add(norm, 3); phraseHits.add(norm); idx = text.indexOf(' ' + norm + ' ', idx + 1); }
    }
    const phraseWords = new Set([...phraseHits].flatMap(p => p.split(' ')));

    for (const t of tokens) {
      if (STOP.has(t) || t.length < 2 || /^\d+$/.test(t)) continue;
      if (phraseWords.has(t)) continue;
      add(t, 1);
    }
    // Repeated two-word phrases that aren't in the dictionary (e.g. "pipeline reviews")
    for (let i = 0; i < tokens.length - 1; i++) {
      const a = tokens[i], b = tokens[i + 1];
      if (STOP.has(a) || STOP.has(b) || /^\d+$/.test(a) || /^\d+$/.test(b) || a.length < 3 || b.length < 3) continue;
      const bg = a + ' ' + b;
      if (phraseHits.has(bg)) continue;
      const re = new RegExp('(^| )' + bg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '( |$)', 'g');
      const n = (text.match(re) || []).length;
      if (n >= 2 && !counts.has(bg)) counts.set(bg, { term: bg, weight: n * 2, count: n });
    }
    // Merge stem variants ("manage", "managed", "managing")
    const merged = new Map();
    for (const e of counts.values()) {
      const k = stemPhrase(e.term);
      const prev = merged.get(k);
      if (!prev) merged.set(k, { ...e });
      else { prev.weight += e.weight; prev.count += e.count; if (e.term.length < prev.term.length) prev.term = e.term; }
    }
    return [...merged.values()].filter(e => e.weight >= (opts.minWeight || 1))
      .sort((a, b) => b.weight - a.weight || a.term.localeCompare(b.term)).slice(0, limit);
  }

  /** Score how well resume text covers the job description's keywords. */
  function matchKeywords(resumeText, jd, opts = {}) {
    const keywords = extractKeywords(jd, opts);
    const rnorm = ' ' + normalize(resumeText) + ' ';
    const rstem = ' ' + rnorm.trim().split(' ').map(stem).join(' ') + ' ';
    const matched = [], missing = [];
    let got = 0, total = 0;
    for (const k of keywords) {
      total += k.weight;
      const hit = rnorm.includes(' ' + k.term + ' ') || rstem.includes(' ' + stemPhrase(k.term) + ' ');
      if (hit) { matched.push(k); got += k.weight; } else missing.push(k);
    }
    const score = total ? Math.round(got / total * 100) : 0;
    const band = score >= 75 ? 'strong' : score >= 50 ? 'fair' : 'weak';
    return { score, band, matched, missing, keywords };
  }

  // ---------- Resume model ----------
  const str = v => (v === null || v === undefined ? '' : String(v)).trim();
  const arr = v => Array.isArray(v) ? v : (typeof v === 'string' && v.trim() ? v.split(/\r?\n|,(?![^(]*\))/).map(s => s.trim()).filter(Boolean) : []);
  const lines = v => Array.isArray(v) ? v.map(str).filter(Boolean) : str(v).split(/\r?\n/).map(s => s.replace(/^[\s•\-*·]+/, '').trim()).filter(Boolean);

  function emptyResume() {
    return { version: 1, layout: 'single', basics: { name: '', title: '', email: '', phone: '', location: '', links: [] },
      summary: '', experience: [], education: [], skills: [], projects: [], certifications: [] };
  }

  /** Parse and normalize resume JSON (string or object). Throws a readable Error on invalid input. Accepts JSON Resume basics too. */
  function parseResume(input) {
    let o = input;
    if (typeof input === 'string') {
      try { o = JSON.parse(input.replace(/^﻿/, '')); } catch (e) { throw new Error('Not valid JSON: ' + e.message); }
    }
    if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('Resume must be a JSON object');
    const r = emptyResume();
    const b = o.basics || {};
    r.layout = o.layout === 'two' ? 'two' : 'single';
    r.basics = { name: str(b.name), title: str(b.title || b.label), email: str(b.email), phone: str(b.phone),
      location: str(typeof b.location === 'object' && b.location ? [b.location.city, b.location.region || b.location.countryCode].filter(Boolean).join(', ') : b.location),
      links: arr(b.links || (b.profiles || []).map(p => p.url) || []).concat(b.url ? [str(b.url)] : []).map(str).filter(Boolean) };
    r.summary = str(o.summary || b.summary);
    r.experience = (o.experience || o.work || []).map(e => ({ title: str(e.title || e.position), company: str(e.company || e.name),
      location: str(e.location), start: str(e.start || e.startDate), end: str(e.end || e.endDate), bullets: lines(e.bullets || e.highlights || e.summary) }));
    r.education = (o.education || []).map(e => ({ degree: str(e.degree || [e.studyType, e.area].filter(Boolean).join(', ')), school: str(e.school || e.institution),
      start: str(e.start || e.startDate), end: str(e.end || e.endDate), details: str(e.details || e.score) }));
    r.skills = arr(o.skills).flatMap(s => typeof s === 'object' && s ? [str(s.name), ...(s.keywords || []).map(str)] : [str(s)]).filter(Boolean);
    r.projects = (o.projects || []).map(p => ({ name: str(p.name), description: str(p.description), link: str(p.link || p.url) }));
    r.certifications = arr(o.certifications || o.certificates).map(c => typeof c === 'object' && c ? str(c.name) : str(c)).filter(Boolean);
    return r;
  }

  const serializeResume = r => JSON.stringify(parseResume(r), null, 2);

  /** Plain text in reading order: what an ATS parser sees. Used for scoring and for "copy as text". */
  function resumeToText(r) {
    const out = [];
    const b = r.basics || {};
    out.push(b.name, b.title, [b.email, b.phone, b.location, ...(b.links || [])].filter(Boolean).join(' | '));
    if (r.summary) out.push('', 'SUMMARY', r.summary);
    if (r.experience && r.experience.length) {
      out.push('', 'EXPERIENCE');
      for (const e of r.experience) {
        out.push([e.title, e.company].filter(Boolean).join(', ') + (e.start || e.end ? ` (${[e.start, e.end].filter(Boolean).join(' - ')})` : ''));
        if (e.location) out.push(e.location);
        for (const x of e.bullets || []) out.push('- ' + x);
      }
    }
    if (r.projects && r.projects.length) { out.push('', 'PROJECTS'); for (const p of r.projects) out.push([p.name, p.description].filter(Boolean).join(': ')); }
    if (r.education && r.education.length) {
      out.push('', 'EDUCATION');
      for (const e of r.education) out.push([e.degree, e.school].filter(Boolean).join(', ') + (e.end ? ` (${e.end})` : ''), e.details);
    }
    if (r.skills && r.skills.length) out.push('', 'SKILLS', r.skills.join(', '));
    if (r.certifications && r.certifications.length) out.push('', 'CERTIFICATIONS', r.certifications.join(', '));
    return out.filter(x => x !== undefined && x !== null).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  /** ATS and recruiter checks. Returns [{ level: 'error'|'warn'|'tip', code, message }]. */
  function atsChecks(r) {
    const issues = [];
    const add = (level, code, message) => issues.push({ level, code, message });
    const b = r.basics || {};
    if (!b.name) add('error', 'name', 'Add your full name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email || '')) add('error', 'email', 'Add a valid email address.');
    if (!(b.phone || '').replace(/\D/g, '').match(/^\d{7,15}$/)) add('warn', 'phone', 'Add a phone number with country code.');
    if (!b.location) add('tip', 'location', 'Add a city and country (or "Remote"). Many ATS filters use location.');
    if (!r.experience || !r.experience.length) add('error', 'experience', 'Add at least one experience entry.');
    const bullets = (r.experience || []).flatMap(e => e.bullets || []);
    const withNum = bullets.filter(x => /\d/.test(x)).length;
    if (bullets.length && withNum / bullets.length < 0.4) add('warn', 'metrics', `Only ${withNum} of ${bullets.length} bullets include a number. Quantify results (%, $, time, volume).`);
    const long = bullets.filter(x => x.split(/\s+/).length > 35).length;
    if (long) add('warn', 'long-bullets', `${long} bullet(s) are longer than 35 words. Keep bullets to 1–2 lines.`);
    const weak = bullets.filter(x => /^(responsible for|duties included|worked on|helped with|tasked with)/i.test(x)).length;
    if (weak) add('tip', 'weak-verbs', `${weak} bullet(s) start with a weak phrase. Lead with an action verb (Led, Built, Grew, Cut).`);
    (r.experience || []).forEach((e, i) => { if (!e.start) add('tip', 'dates', `Experience #${i + 1} has no start date. An ATS uses dates to calculate experience.`); });
    if (!r.skills || r.skills.length < 5) add('warn', 'skills', 'List at least 5 skills, using the same words the job description uses.');
    if (!r.summary) add('tip', 'summary', 'Add a 2–3 line summary that names the target role.');
    const words = resumeToText(r).split(/\s+/).length;
    if (words > 900) add('tip', 'length', `About ${words} words. Aim for 400–800 (1–2 pages).`);
    if (/[│┃▪■◆★✓✔➤►]/.test(resumeToText(r))) add('warn', 'symbols', 'Remove decorative symbols. Some ATS parsers turn them into garbage characters.');
    if (r.layout === 'two') add('tip', 'layout', 'Two-column layouts can be read out of order by older ATS. Use single-column for online applications.');
    return issues;
  }

  // ---------- Cover letters ----------
  const COVER_TEMPLATES = {
    classic: {
      name: 'Classic professional',
      body: `Dear {{manager}},

I am applying for the {{role}} position at {{company}}. With {{years}} years of experience in {{field}}, I have built a track record of {{achievement}}, and I would like to bring that experience to your team.

In my current role as {{currentTitle}}, I {{proof}}. The {{role}} role stood out to me because {{why}}. I am confident I can contribute from the first month, especially in {{keywords}}.

Thank you for your time and consideration. I would welcome the chance to discuss how I can help {{company}}.

Sincerely,
{{name}}
{{contact}}`
    },
    story: {
      name: 'Story-led (career switcher)',
      body: `Dear {{manager}},

{{hook}} That moment is why I'm applying for the {{role}} role at {{company}}.

Over {{years}} years in {{field}}, I learned to {{transferable}}. Most recently, as {{currentTitle}}, I {{proof}}. These skills carry over directly to {{keywords}}.

What draws me to {{company}} is {{why}}. I'd love to show you what I can bring to the team.

Best regards,
{{name}}
{{contact}}`
    },
    concise: {
      name: 'Concise (remote / startup)',
      body: `Hi {{manager}},

I'm {{name}}, a {{currentTitle}} applying for the {{role}} role at {{company}}.

Why I'm a fit:
- {{achievement}}
- {{proof}}
- Hands-on with {{keywords}}

Why {{company}}: {{why}}

Happy to share more or jump on a call. Thanks!

{{name}}
{{contact}}`
    }
  };

  /** Fill a cover letter template. Unknown or empty fields become [bracketed placeholders] so nothing is silently lost. */
  function fillCoverLetter(templateId, fields = {}) {
    const t = COVER_TEMPLATES[templateId];
    if (!t) throw new Error('Unknown cover letter template: ' + templateId);
    const f = { manager: 'Hiring Manager', ...Object.fromEntries(Object.entries(fields).filter(([, v]) => str(v) !== '')) };
    return t.body.replace(/\{\{(\w+)\}\}/g, (_, k) => (f[k] !== undefined ? str(f[k]) : `[${k}]`));
  }

  /** Cover letter fields derived from a resume and a job match. */
  function coverFieldsFromResume(r, match, extra = {}) {
    const b = r.basics || {};
    const cur = (r.experience || [])[0] || {};
    return {
      name: b.name, contact: [b.email, b.phone].filter(Boolean).join(' · '),
      currentTitle: cur.title || b.title, proof: (cur.bullets || [])[0] ? lowerFirst(cur.bullets[0]) : undefined,
      achievement: (cur.bullets || [])[1] ? lowerFirst(cur.bullets[1]) : undefined,
      keywords: match && match.matched.length ? match.matched.slice(0, 3).map(k => k.term).join(', ') : undefined,
      ...extra
    };
  }
  function lowerFirst(s) { s = str(s).replace(/\.$/, ''); return /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s; }

  function sampleResume() {
    return parseResume({
      layout: 'single',
      basics: { name: 'Alex Morgan', title: 'Senior Product Marketing Manager', email: 'alex.morgan@example.com', phone: '+1 415 555 0134',
        location: 'San Francisco, CA (Remote OK)', links: ['linkedin.com/in/alexmorgan', 'alexmorgan.dev'] },
      summary: 'Product marketing manager with 7 years of B2B SaaS experience. I lead go-to-market launches, positioning and sales enablement, and work closely with product, sales and customer success teams.',
      experience: [
        { title: 'Senior Product Marketing Manager', company: 'Northwind Analytics', location: 'Remote', start: '2022-03', end: 'Present',
          bullets: ['Led go-to-market for 4 product launches, generating $3.2M in new pipeline within two quarters',
            'Rebuilt positioning and messaging for the core platform, lifting demo-to-close rate from 18% to 26%',
            'Created a sales enablement program (battlecards, demo scripts, training) adopted by 40+ account executives',
            'Ran A/B testing on pricing page and onboarding emails, increasing trial conversion by 31%'] },
        { title: 'Product Marketing Manager', company: 'Brightline CRM', location: 'Austin, TX', start: '2019-01', end: '2022-02',
          bullets: ['Owned competitive intelligence for 6 competitors and published a monthly win/loss report',
            'Partnered with product management on roadmap research through 50+ customer interviews',
            'Launched a customer advocacy program that produced 25 case studies and 120 G2 reviews'] }
      ],
      education: [{ degree: 'B.A., Economics', school: 'University of Texas at Austin', end: '2018' }],
      skills: ['Go-to-market strategy', 'Positioning and messaging', 'Sales enablement', 'Competitive intelligence', 'A/B testing',
        'Customer research', 'HubSpot', 'Salesforce', 'Google Analytics', 'SQL', 'Cross-functional leadership'],
      projects: [{ name: 'Launch Playbook', description: 'Open template used by 300+ marketers to plan SaaS launches' }],
      certifications: ['Pragmatic Institute PMC-III', 'HubSpot Inbound Marketing']
    });
  }

  return { STOP, PHRASES, SYNONYMS, tokenize, stem, normalize, extractKeywords, matchKeywords, emptyResume, parseResume, serializeResume,
    resumeToText, atsChecks, COVER_TEMPLATES, fillCoverLetter, coverFieldsFromResume, sampleResume };
});
