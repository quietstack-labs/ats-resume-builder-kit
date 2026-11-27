const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../core.js');

const JD = `Senior Product Marketing Manager. We're looking for someone to lead go-to-market launches and own positioning and messaging.
You will build sales enablement and competitive intelligence programs and work cross-functional with product management.
Requirements: HubSpot, Salesforce, SQL, A/B testing. Experience with AWS and Python is a plus. Product marketing experience required.`;

test('tokenizer keeps tech tokens intact', () => {
  assert.deepEqual(R.tokenize('C++, C#, .NET, Node.js and CI/CD; e-mail.'), ['c++', 'c#', '.net', 'node.js', 'and', 'ci/cd', 'e-mail']);
});

test('stemmer merges simple inflections', () => {
  assert.equal(R.stem('managed'), R.stem('manages'));
  assert.equal(R.stem('apis'), 'api');
  assert.equal(R.stem('strategies'), 'strategy');
  assert.equal(R.stem('c++'), 'c++');
});

test('keyword extraction drops stopwords and boosts multi-word skills', () => {
  const kws = R.extractKeywords(JD);
  const terms = kws.map(k => k.term);
  for (const t of ['product marketing', 'sales enablement', 'competitive intelligence', 'a/b testing', 'hubspot', 'salesforce', 'sql'])
    assert.ok(terms.includes(t), `missing ${t}`);
  for (const t of ['the', 'and', 'with', 'experience', 'required', 'looking']) assert.ok(!terms.includes(t), `stopword ${t} kept`);
  const w = t => kws.find(k => k.term === t).weight;
  assert.ok(w('sales enablement') > w('sql'), 'phrases outweigh single words');
});

test('phrase words are not double counted as single words', () => {
  const terms = R.extractKeywords('Machine learning engineer. Machine learning in production.').map(k => k.term);
  assert.ok(terms.includes('machine learning'));
  assert.ok(!terms.includes('machine') && !terms.includes('learning'));
});

test('synonyms match both directions (AWS / Amazon Web Services, JS / JavaScript)', () => {
  assert.equal(R.matchKeywords('Deployed on Amazon Web Services', 'AWS required').score, 100);
  assert.equal(R.matchKeywords('Built with JS', 'JavaScript').score, 100);
  assert.equal(R.matchKeywords('Kubernetes clusters', 'k8s').score, 100);
});

test('matching is case-insensitive and tolerant of inflection', () => {
  const m = R.matchKeywords('Managed SALESFORCE dashboards', 'manage salesforce dashboard');
  assert.equal(m.score, 100);
  assert.equal(m.missing.length, 0);
});

test('sample resume scores strong and reports the real gaps', () => {
  const m = R.matchKeywords(R.resumeToText(R.sampleResume()), JD);
  assert.ok(m.score >= 75, `score ${m.score}`);
  assert.equal(m.band, 'strong');
  const missing = m.missing.map(k => k.term);
  assert.ok(missing.includes('python'));
  assert.ok(missing.includes('amazon web services'));
  assert.ok(!missing.includes('salesforce'));
});

test('score is the weighted share of matched keywords and bands are correct', () => {
  const m = R.matchKeywords('python', 'python java');
  assert.equal(m.score, 50);
  assert.equal(m.band, 'fair');
  assert.equal(R.matchKeywords('nothing', 'python java golang').band, 'weak');
  assert.equal(R.matchKeywords('anything', '').score, 0);
});

test('a keyword does not match inside another word', () => {
  assert.equal(R.matchKeywords('javascript developer', 'java').score, 0);
});

test('parseResume normalizes strings, bullet characters and comma lists', () => {
  const r = R.parseResume(JSON.stringify({
    basics: { name: '  Ana  ', email: 'ana@x.io' },
    experience: [{ title: 'Dev', company: 'Co', bullets: '• Built X\n- Cut costs 20%\n\n* Led 3 people' }],
    skills: 'SQL, Python, Excel'
  }));
  assert.equal(r.basics.name, 'Ana');
  assert.deepEqual(r.experience[0].bullets, ['Built X', 'Cut costs 20%', 'Led 3 people']);
  assert.deepEqual(r.skills, ['SQL', 'Python', 'Excel']);
  assert.equal(r.layout, 'single');
});

test('parseResume imports JSON Resume (jsonresume.org) format', () => {
  const r = R.parseResume({
    basics: { name: 'Ben', label: 'Engineer', email: 'b@x.io', location: { city: 'Berlin', countryCode: 'DE' }, profiles: [{ url: 'github.com/ben' }] },
    work: [{ position: 'SWE', name: 'Acme', startDate: '2020-01', highlights: ['Shipped Y'] }],
    education: [{ institution: 'TU', studyType: 'BSc', area: 'CS', endDate: '2019' }],
    skills: [{ name: 'Backend', keywords: ['Go', 'Postgres'] }]
  });
  assert.equal(r.basics.title, 'Engineer');
  assert.equal(r.basics.location, 'Berlin, DE');
  assert.deepEqual(r.basics.links, ['github.com/ben']);
  assert.equal(r.experience[0].company, 'Acme');
  assert.equal(r.experience[0].start, '2020-01');
  assert.equal(r.education[0].degree, 'BSc, CS');
  assert.deepEqual(r.skills, ['Backend', 'Go', 'Postgres']);
});

test('parseResume rejects invalid JSON with a readable error', () => {
  assert.throws(() => R.parseResume('{bad'), /Not valid JSON/);
  assert.throws(() => R.parseResume('[1,2]'), /JSON object/);
});

test('save then load round-trips without loss', () => {
  const a = R.sampleResume();
  const b = R.parseResume(R.serializeResume(a));
  assert.deepEqual(b, a);
});

test('plain text export is in ATS reading order', () => {
  const t = R.resumeToText(R.sampleResume());
  const order = ['Alex Morgan', 'SUMMARY', 'EXPERIENCE', 'PROJECTS', 'EDUCATION', 'SKILLS', 'CERTIFICATIONS'].map(s => t.indexOf(s));
  order.forEach(i => assert.ok(i >= 0));
  assert.deepEqual([...order].sort((x, y) => x - y), order);
  assert.ok(t.includes('- Led go-to-market for 4 product launches'));
});

test('ATS checks pass for the sample and flag common problems', () => {
  assert.deepEqual(R.atsChecks(R.sampleResume()), []);
  const bad = R.parseResume({ basics: { name: '', email: 'nope' }, layout: 'two',
    experience: [{ title: 'X', bullets: ['Responsible for things', 'Worked on stuff', 'Did ★ things'] }], skills: ['a'] });
  const codes = R.atsChecks(bad).map(i => i.code);
  for (const c of ['name', 'email', 'phone', 'metrics', 'weak-verbs', 'skills', 'dates', 'symbols', 'layout']) assert.ok(codes.includes(c), `missing ${c}`);
});

test('three cover letter templates fill from resume and leave visible placeholders', () => {
  assert.equal(Object.keys(R.COVER_TEMPLATES).length, 3);
  const r = R.sampleResume();
  const m = R.matchKeywords(R.resumeToText(r), JD);
  for (const id of Object.keys(R.COVER_TEMPLATES)) {
    const txt = R.fillCoverLetter(id, R.coverFieldsFromResume(r, m, { company: 'Globex', role: 'PMM' }));
    assert.ok(txt.includes('Globex') && txt.includes('PMM') && txt.includes('Alex Morgan'), id);
    assert.ok(!/\{\{/.test(txt), `${id} has unfilled braces`);
  }
  const blank = R.fillCoverLetter('classic', {});
  assert.ok(blank.includes('Dear Hiring Manager'));
  assert.ok(blank.includes('[company]'));
  assert.throws(() => R.fillCoverLetter('nope'), /Unknown/);
});

const fs = require('node:fs');
const path = require('node:path');
const PRO = path.join(__dirname, '..', 'pro', 'resumes');
test('Pro example resumes load and pass ATS checks', { skip: !fs.existsSync(PRO) && 'pro pack not included' }, () => {
  const files = fs.readdirSync(PRO).filter(f => f.endsWith('.json'));
  assert.ok(files.length >= 5);
  for (const f of files) {
    const r = R.parseResume(fs.readFileSync(path.join(PRO, f), 'utf8'));
    const problems = R.atsChecks(r).filter(i => i.level !== 'tip');
    assert.deepEqual(problems, [], f);
  }
});
