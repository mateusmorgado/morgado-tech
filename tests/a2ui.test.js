// lib/a2ui.js: every payload must compile to a well-formed Google A2UI v1.0 message triple.
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  CATALOG_ID, PROJECTS, CREDENTIALS, GALLERIES, FAVORITES, buildA2UIMessages,
} = require('../lib/a2ui');
const PREDEFINED = require('../lib/predefined.json');

function getPath(obj, path) {
  return path.split('/').filter(Boolean).reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

// Collects every { '@path': ... } binding inside a component.
function bindings(node, out = []) {
  if (Array.isArray(node)) node.forEach(n => bindings(n, out));
  else if (node && typeof node === 'object') {
    if (typeof node['@path'] === 'string') out.push(node['@path']);
    Object.values(node).forEach(v => bindings(v, out));
  }
  return out;
}

function assertWellFormed(messages, surfaceId) {
  assert.equal(messages.length, 3, 'createSurface, updateDataModel, updateComponents');
  messages.forEach(m => assert.equal(m.version, '1.0'));
  const [create, data, comps] = messages;
  assert.deepEqual(create.createSurface, { surfaceId, catalogId: CATALOG_ID });
  assert.equal(data.updateDataModel.surfaceId, surfaceId);
  assert.equal(comps.updateComponents.surfaceId, surfaceId);

  const model = data.updateDataModel.value;
  const components = comps.updateComponents.components;
  const ids = components.map(c => c.id);
  assert.equal(new Set(ids).size, ids.length, 'component ids are unique');
  assert.equal(components[0].id, 'root', 'root component comes first');

  const known = new Set(ids);
  const referenced = new Set();
  for (const c of components) {
    for (const child of c.children?.items || []) {
      assert.ok(known.has(child), `${c.id} references missing child ${child}`);
      referenced.add(child);
    }
    for (const p of bindings(c)) {
      assert.notEqual(getPath(model, p), undefined, `${c.id} binds to empty data path ${p}`);
    }
  }
  for (const id of ids) {
    if (id !== 'root') assert.ok(referenced.has(id), `component ${id} is never placed in the tree`);
  }
}

test('returns nothing for empty or unknown payloads', () => {
  assert.deepEqual(buildA2UIMessages(null), []);
  assert.deepEqual(buildA2UIMessages({ kind: 'none' }), []);
  assert.deepEqual(buildA2UIMessages({ kind: 'projects', projectIds: ['does-not-exist'] }), []);
});

test('drops unknown ids and caps projects at four', () => {
  const ids = [...Object.keys(PROJECTS), 'bogus'];
  const msgs = buildA2UIMessages({ kind: 'projects', projectIds: ids }, 'en', 's-test');
  const projects = msgs[1].updateDataModel.value.projects;
  assert.ok(projects.length <= 4);
  assert.ok(projects.every(p => PROJECTS[p.id]));
});

test('deduplicates follow-up chips and keeps at most three', () => {
  const msgs = buildA2UIMessages(
    { kind: 'none', followups: ['A', 'A', 'B', 'C', 'D'] }, 'de', 's-test');
  assert.deepEqual(msgs[1].updateDataModel.value.followups.map(f => f.label), ['A', 'B', 'C']);
});

test('uses the requested language for labels', () => {
  const id = Object.keys(PROJECTS)[0];
  const de = buildA2UIMessages({ kind: 'projects', projectIds: [id] }, 'de', 's');
  const en = buildA2UIMessages({ kind: 'projects', projectIds: [id] }, 'en', 's');
  assert.equal(de[1].updateDataModel.value.projects[0].title, PROJECTS[id].title.de);
  assert.equal(en[1].updateDataModel.value.projects[0].title, PROJECTS[id].title.en);
});

for (const entry of PREDEFINED) {
  test(`predefined answer "${entry.id}" compiles to valid A2UI`, () => {
    assertWellFormed(buildA2UIMessages(entry, entry.replyLang, `s-${entry.id}`), `s-${entry.id}`);
  });
}

test('predefined answers only reference catalog entries that exist', () => {
  for (const e of PREDEFINED) {
    for (const id of e.projectIds || []) assert.ok(PROJECTS[id], `${e.id}: project ${id}`);
    for (const id of e.credentialIds || []) assert.ok(CREDENTIALS[id], `${e.id}: credential ${id}`);
    if (e.galleryId) assert.ok(GALLERIES[e.galleryId], `${e.id}: gallery ${e.galleryId}`);
    if (e.favoriteId) assert.ok(FAVORITES[e.favoriteId], `${e.id}: favorite ${e.favoriteId}`);
  }
});

test('predefined answers come in German and English pairs', () => {
  const base = id => id.replace(/_(de|en)$/, '');
  const langs = {};
  for (const e of PREDEFINED) (langs[base(e.id)] ||= new Set()).add(e.replyLang);
  for (const [id, set] of Object.entries(langs)) assert.deepEqual([...set].sort(), ['de', 'en'], id);
});
