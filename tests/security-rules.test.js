const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const rules = JSON.parse(fs.readFileSync(path.join(root, 'database.rules.json'), 'utf8')).rules;
const store = rules.$store;

test('la lecture des données métier exige un rôle Firebase attribué', () => {
  assert.equal(store['.read'], undefined, 'aucune autorisation de lecture générale au niveau boutique');
  assert.match(store.$key['.read'], /auth != null/);
  assert.match(store.$key['.read'], /user_roles/);
  for (const role of ['administrateur', 'caissier', 'technicien', 'responsable_stock']) assert.ok(store.$key['.read'].includes(role), 'rôle autorisé absent : ' + role);
  assert.match(store.$key['.read'], /\$key != 'user_roles'/);
  assert.match(store.$key['.read'], /\$key != 'analytics'/);
});

test('les rôles ne peuvent pas être créés par auto-promotion', () => {
  assert.match(store.user_roles['.write'], /administrateur/);
  assert.equal(store.user_roles.$uid['.write'], undefined);
  assert.match(store.user_roles.$uid['.read'], /auth.uid == \$uid/);
});

test('les données analytiques restent réservées à un administrateur', () => {
  assert.match(store.analytics['.read'], /administrateur/);
  assert.equal(store.$key['.read'].includes('analytics'), true);
  assert.equal(store.$key['.write'].includes('analytics'), true);
});

test('le catalogue partagé conserve sa lecture publique intentionnelle', () => {
  assert.equal(rules.samassa_catalogues.$id['.read'], true);
});

test('la page de configuration ne recommande plus de règles Firebase ouvertes', () => {
  const html = fs.readFileSync(path.join(root, 'setup-firebase.html'), 'utf8');
  assert.match(html, /firebase deploy --only database/);
  assert.doesNotMatch(html, /Les règles doivent contenir <code>"\.read": true, "\.write": true/);
  assert.doesNotMatch(html, /Démarrer en mode test/);
});
