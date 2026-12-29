const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { local } = require('./support/local.cjs');
const load = local();
const { lessons } = load('src/lib/lessons');
const { lessonSeasons } = load('src/lib/lessonAttempts');
const { courseCertificate } = load('src/lib/courseCertificate');
const ids = lessons.map(lesson => lesson.id);

test('only every known lesson qualifies, including each lesson in the short final season', () => {
  for (const missing of ids) {
    const partial = ids.filter(id => id !== missing);
    assert.equal(courseCertificate([...partial, partial[0], 'legacy'], false), null);
  }
  const card = courseCertificate([...ids].reverse(), false);
  assert.equal(card.summary, lessons.length + ' lessons · ' + lessonSeasons.length + ' seasons');
  assert.match(card.caption, /Educational use only. No professional accreditation/);
  assert.equal(courseCertificate(['private-note', ...ids, ids[0]], false).caption, card.caption);
});

test('English and Amharic certificate artwork renders one run per SVG label without a name, score, inferred date or private data', () => {
  const { CertificateArtwork, CourseCertificate } = local({
    react: React, 'react-native': {}, '../lib/theme': { fonts: { ethiopic: 'NotoSansEthiopic' } },
    './design': { AppButton: ({ label }) => React.createElement('button', {}, label) },
    'react-native-svg': { __esModule: true, default: 'svg', Line: 'line', Rect: 'rect', Circle: 'circle', Path: 'path',
      Text: ({ children, ...props }) => {
        assert.equal(typeof children, 'string');
        return React.createElement('text', props, children);
      } },
  })('src/components/CourseCertificate');
  const preview = completed => renderToStaticMarkup(React.createElement(CourseCertificate, { completed, am: false }));
  assert.equal(preview(ids.slice(1)), '');
  assert.match(preview(ids), /Preview course certificate/);
  assert.doesNotMatch(preview(ids), /Share|Save PNG|svg/);
  for (const am of [true, false]) {
    const copy = courseCertificate([...ids, 'name@example.com'], am);
    const svg = renderToStaticMarkup(React.createElement(CertificateArtwork, {
      copy, am, size: 1080, learner: 'private-note', wallet: { balance: 12345 },
    }));
    assert.match(svg, /viewBox="0 0 1080 1080"/);
    for (const text of [copy.title, copy.subtitle, copy.disclaimer, copy.summary]) assert.ok(svg.includes(text));
    if (am) assert.match(svg, /የሙያ ብቃትን አያረጋግጥም/);
    assert.doesNotMatch(svg + copy.caption, /@|private-note|12345|20\d\d-|%|\$|XP/);
  }
});

test('incomplete exports never touch disk or sharing, eligible exports reuse the public PNG pipeline', async () => {
  const writes = [], shared = [];
  const { exportCertificate } = local({
    'expo-file-system': { Paths: { cache: 'temporary' }, File: class {
      constructor(parent, name) { this.uri = parent + '/' + name; }
      create() {}
      async write(data, options) { writes.push([data, options.encoding]); }
    } },
    'react-native': { Platform: { OS: 'android' } },
    'expo-sharing': { isAvailableAsync: async () => true, shareAsync: async (uri, options) => shared.push({ uri, ...options }) },
  })('src/lib/cardExport');
  await assert.rejects(exportCertificate('image', ids.slice(1), false, 'share'), /incomplete/);
  assert.equal(writes.length, 0);
  assert.equal(shared.length, 0);
  await exportCertificate('image', [...ids, 'private-note'], true, 'share');
  assert.deepEqual(writes, [['image', 'base64']]);
  assert.equal(shared.length, 1);
  assert.equal(shared[0].uri, 'temporary/PipWise-course-am.png');
  assert.equal(shared[0].mimeType, 'image/png');
  assert.equal(shared[0].dialogTitle, courseCertificate(ids, true).caption);
  assert.doesNotMatch(JSON.stringify(shared), /private-note/);
});
