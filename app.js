(function () {
  'use strict';
  const R = window.ResumeCore;
  const CFG = window.KIT_CONFIG || {};
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KEY = 'ats-resume-v1';

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } }
  };

  let state = (() => { const s = store.get(KEY, null); try { return s ? R.parseResume(s.resume) : R.sampleResume(); } catch { return R.sampleResume(); } })();
  const saved = store.get(KEY, {}) || {};
  let font = saved.font || 'sans';
  let cl = saved.cl || { template: 'classic', fields: {}, body: '' };

  // ---------- Repeatable sections ----------
  const SECTIONS = {
    experience: { fields: [['title', 'Job title'], ['company', 'Company'], ['location', 'Location'], ['start', 'Start (e.g. 2022-03)'], ['end', 'End (or Present)']], area: ['bullets', 'Achievements (one per line, start with a verb, add numbers)'], blank: () => ({ title: '', company: '', location: '', start: '', end: '', bullets: [] }) },
    education: { fields: [['degree', 'Degree'], ['school', 'School'], ['start', 'Start'], ['end', 'End / graduation']], area: ['details', 'Details (honors, GPA, coursework)'], blank: () => ({ degree: '', school: '', start: '', end: '', details: '' }) },
    projects: { fields: [['name', 'Project name'], ['link', 'Link']], area: ['description', 'One-line description with a result'], blank: () => ({ name: '', description: '', link: '' }) }
  };

  function renderSection(name) {
    const S = SECTIONS[name];
    $(name).innerHTML = state[name].map((item, i) => `
      <fieldset class="entry" data-sec="${name}" data-i="${i}">
        <div class="entry-head"><b>${esc(item[S.fields[0][0]] || 'New entry')}</b>
          <span><button type="button" class="ghost small" data-move="-1" aria-label="Move up">↑</button><button type="button" class="ghost small" data-move="1" aria-label="Move down">↓</button><button type="button" class="ghost small" data-del aria-label="Remove">✕</button></span></div>
        <div class="grid2">${S.fields.map(([k, lab]) => `<label>${lab}<input data-k="${k}" value="${esc(item[k])}"></label>`).join('')}</div>
        <label>${S.area[1]}<textarea data-k="${S.area[0]}" rows="${name === 'experience' ? 4 : 2}">${esc(Array.isArray(item[S.area[0]]) ? item[S.area[0]].join('\n') : item[S.area[0]])}</textarea></label>
      </fieldset>`).join('');
  }

  function fillEditor() {
    document.querySelectorAll('[data-b]').forEach(el => { const k = el.dataset.b; el.value = k === 'links' ? state.basics.links.join('\n') : state.basics[k]; });
    $('summary').value = state.summary;
    $('skills').value = state.skills.join(', ');
    $('certifications').value = state.certifications.join('\n');
    $('layout').value = state.layout;
    $('font').value = font;
    Object.keys(SECTIONS).forEach(renderSection);
  }

  function readEditor() {
    const splitList = v => v.split(/\r?\n|,/).map(s => s.trim()).filter(Boolean);
    document.querySelectorAll('[data-b]').forEach(el => {
      const k = el.dataset.b; state.basics[k] = k === 'links' ? el.value.split(/\r?\n/).map(s => s.trim()).filter(Boolean) : el.value.trim();
    });
    state.summary = $('summary').value.trim();
    state.skills = splitList($('skills').value);
    state.certifications = $('certifications').value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    state.layout = $('layout').value;
    document.querySelectorAll('fieldset.entry').forEach(fs => {
      const item = state[fs.dataset.sec][+fs.dataset.i]; if (!item) return;
      fs.querySelectorAll('[data-k]').forEach(el => {
        const k = el.dataset.k;
        item[k] = k === 'bullets' ? el.value.split(/\r?\n/).map(s => s.replace(/^[\s•\-*·]+/, '').trim()).filter(Boolean) : el.value.trim();
      });
      fs.querySelector('.entry-head b').textContent = item[SECTIONS[fs.dataset.sec].fields[0][0]] || 'New entry';
    });
  }

  // ---------- Preview ----------
  const dates = (a, b) => [a, b].filter(Boolean).join(' – ');
  function renderPreview() {
    const r = state, b = r.basics;
    const contact = [b.email, b.phone, b.location, ...b.links].filter(Boolean).map(esc).join('<span class="sep"> | </span>');
    const sec = (title, html) => html ? `<section class="r-sec"><h2>${title}</h2>${html}</section>` : '';
    const exp = r.experience.map(e => `<div class="r-item"><div class="r-row"><h3>${esc(e.title)}${e.company ? `<span class="r-org">, ${esc(e.company)}</span>` : ''}</h3><span class="r-date">${esc(dates(e.start, e.end))}</span></div>${e.location ? `<div class="r-sub">${esc(e.location)}</div>` : ''}${e.bullets.length ? `<ul>${e.bullets.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div>`).join('');
    const edu = r.education.map(e => `<div class="r-item"><div class="r-row"><h3>${esc(e.degree)}${e.school ? `<span class="r-org">, ${esc(e.school)}</span>` : ''}</h3><span class="r-date">${esc(dates(e.start, e.end))}</span></div>${e.details ? `<div class="r-sub">${esc(e.details)}</div>` : ''}</div>`).join('');
    const proj = r.projects.map(p => `<div class="r-item"><b>${esc(p.name)}</b>${p.description ? `: ${esc(p.description)}` : ''}${p.link ? ` <span class="r-sub">(${esc(p.link)})</span>` : ''}</div>`).join('');
    const skills = r.skills.length ? (r.layout === 'two' ? `<ul class="r-skills">${r.skills.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : `<p>${r.skills.map(esc).join(', ')}</p>`) : '';
    const certs = r.certifications.length ? `<ul class="r-plain">${r.certifications.map(c => `<li>${esc(c)}</li>`).join('')}</ul>` : '';
    const head = `<header class="r-head"><h1>${esc(b.name || 'Your Name')}</h1>${b.title ? `<div class="r-title">${esc(b.title)}</div>` : ''}<div class="r-contact">${contact}</div></header>`;
    const main = sec('Summary', r.summary ? `<p>${esc(r.summary)}</p>` : '') + sec('Experience', exp) + sec('Projects', proj);
    const side = sec('Skills', skills) + sec('Education', edu) + sec('Certifications', certs);
    // Main content comes first in the DOM in both layouts, so text extraction reads in a sensible order.
    $('resume').className = `page ${r.layout === 'two' ? 'two' : 'single'} font-${font}`;
    $('resume').innerHTML = r.layout === 'two'
      ? `${head}<div class="r-cols"><div class="r-main">${main}</div><div class="r-side">${side}</div></div>`
      : `${head}${sec('Summary', r.summary ? `<p>${esc(r.summary)}</p>` : '')}${sec('Experience', exp)}${sec('Skills', skills)}${sec('Projects', proj)}${sec('Education', edu)}${sec('Certifications', certs)}`;
  }

  // ---------- Matcher ----------
  let lastMatch = null;
  function renderMatch() {
    const jd = $('jd').value.trim();
    if (!jd) { $('score').hidden = true; $('kw-missing').innerHTML = $('kw-matched').innerHTML = ''; lastMatch = null; return; }
    const m = R.matchKeywords(R.resumeToText(state), jd);
    lastMatch = m;
    $('score').hidden = false;
    $('score-num').textContent = m.score;
    $('ring').style.setProperty('--p', m.score);
    $('ring').dataset.band = m.band;
    $('score-band').textContent = { strong: 'Strong match', fair: 'Fair match', weak: 'Weak match' }[m.band];
    $('score-note').textContent = m.band === 'strong' ? 'Covers most key terms. Check that each one is backed by a real bullet.' : 'Add the missing terms you genuinely have, in your bullets and skills, using the same words.';
    const chips = (list, cls) => list.map(k => `<span class="chip ${cls}" title="weight ${k.weight}">${esc(k.term)}</span>`).join('');
    $('kw-missing').innerHTML = m.missing.length ? `<h3>Missing (${m.missing.length})</h3>${chips(m.missing, 'miss')}` : '';
    $('kw-matched').innerHTML = m.matched.length ? `<h3>Matched (${m.matched.length})</h3>${chips(m.matched, 'hit')}` : '';
  }

  function renderChecks() {
    const issues = R.atsChecks(state);
    $('checks').innerHTML = issues.length ? issues.map(i => `<li class="${i.level}">${esc(i.message)}</li>`).join('') : '<li class="ok">No issues found.</li>';
  }

  // ---------- Cover letter ----------
  function clFields() {
    const f = {};
    document.querySelectorAll('[data-cl]').forEach(el => { f[el.dataset.cl] = el.value.trim(); });
    return f;
  }
  function generateLetter() {
    cl.template = $('cl-template').value; cl.fields = clFields();
    cl.body = R.fillCoverLetter(cl.template, R.coverFieldsFromResume(state, lastMatch, cl.fields));
    $('cl-body').value = cl.body; renderLetterHeader(); persist();
  }
  function renderLetterHeader() {
    const b = state.basics;
    const date = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    $('cl-header').innerHTML = `<h1>${esc(b.name || 'Your Name')}</h1><div class="r-contact">${[b.email, b.phone, b.location].filter(Boolean).map(esc).join(' | ')}</div><p class="cl-date">${date}</p>`;
    $('cl-print').textContent = $('cl-body').value;
  }

  // ---------- Persist & update ----------
  let t;
  function persist() { store.set(KEY, { resume: state, font, cl }); }
  function update() {
    readEditor(); renderPreview(); renderMatch(); renderChecks();
    clearTimeout(t); t = setTimeout(persist, 250);
  }
  function toast(msg) { const el = $('toast'); el.textContent = msg; el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 2200); }
  function loadResume(r) { state = R.parseResume(r); fillEditor(); update(); }

  // ---------- Events ----------
  $('view-resume').addEventListener('input', e => { if (e.target.id === 'jd') { store.set(KEY + '-jd', e.target.value); renderMatch(); } else update(); });
  $('view-resume').addEventListener('change', e => { if (e.target.id === 'font') { font = e.target.value; update(); } else if (e.target.id === 'layout') update(); });
  $('view-resume').addEventListener('click', e => {
    const add = e.target.closest('[data-add]');
    if (add) { readEditor(); state[add.dataset.add].push(SECTIONS[add.dataset.add].blank()); renderSection(add.dataset.add); update(); return; }
    const fs = e.target.closest('fieldset.entry'); if (!fs) return;
    const list = state[fs.dataset.sec], i = +fs.dataset.i;
    if (e.target.closest('[data-del]')) { readEditor(); list.splice(i, 1); }
    else if (e.target.closest('[data-move]')) {
      readEditor(); const j = i + +e.target.closest('[data-move]').dataset.move;
      if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]];
    } else return;
    renderSection(fs.dataset.sec); update();
  });

  document.querySelectorAll('[data-tab]').forEach(btn => btn.addEventListener('click', () => {
    document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('active', b === btn));
    const cover = btn.dataset.tab === 'cover';
    $('view-resume').hidden = cover; $('view-cover').hidden = !cover;
    document.body.dataset.view = btn.dataset.tab;
    if (cover) { if (!cl.body) generateLetter(); else renderLetterHeader(); }
  }));

  $('cl-template').innerHTML = Object.entries(R.COVER_TEMPLATES).map(([id, t]) => `<option value="${id}">${esc(t.name)}</option>`).join('');
  $('cl-template').value = cl.template;
  document.querySelectorAll('[data-cl]').forEach(el => { el.value = (cl.fields || {})[el.dataset.cl] || ''; });
  $('cl-generate').addEventListener('click', generateLetter);
  $('cl-template').addEventListener('change', generateLetter);
  $('cl-body').addEventListener('input', () => { cl.body = $('cl-body').value; $('cl-print').textContent = cl.body; clearTimeout(t); t = setTimeout(persist, 250); });

  $('btn-print').addEventListener('click', () => {
    const b = state.basics; const prev = document.title;
    document.title = [b.name || 'Resume', document.body.dataset.view === 'cover' ? 'Cover Letter' : 'Resume'].join(' - ');
    window.print(); setTimeout(() => { document.title = prev; }, 500);
  });
  $('btn-save').addEventListener('click', () => {
    const blob = new Blob([R.serializeResume(state)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = (state.basics.name || 'resume').replace(/[^\w-]+/g, '-').toLowerCase() + '.json';
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
    toast('Saved resume JSON');
  });
  $('file-load').addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = () => { try { loadResume(rd.result); toast('Resume loaded'); } catch (err) { toast(err.message); } e.target.value = ''; };
    rd.readAsText(f);
  });
  $('btn-text').addEventListener('click', async () => {
    const text = R.resumeToText(state);
    try { await navigator.clipboard.writeText(text); toast('Copied plain text. Paste it into application forms.'); }
    catch { toast('Copy failed. Select the preview text instead.'); }
  });
  $('btn-sample').addEventListener('click', () => { loadResume(R.sampleResume()); toast('Sample loaded'); });
  $('btn-clear').addEventListener('click', () => { loadResume(R.emptyResume()); toast('Cleared. Use Sample to bring the example back.'); });

  // ---------- Init ----------
  if (CFG.brand) { $('brand').textContent = CFG.brand; }
  if (CFG.buyUrl) $('buy-link').href = CFG.buyUrl; else $('buy-link').hidden = true;
  document.body.dataset.view = 'resume';
  const savedJd = store.get(KEY + '-jd', '');
  $('jd').value = typeof savedJd === 'string' ? savedJd : '';
  fillEditor(); update();
  $('cl-body').value = cl.body || '';
})();
