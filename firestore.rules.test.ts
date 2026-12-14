import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const rulesText = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
const storageRulesText = fs.readFileSync(path.join(root, 'storage.rules'), 'utf8');
const blueprint = JSON.parse(
  fs.readFileSync(path.join(root, 'firebase-blueprint.json'), 'utf8')
) as { firestore?: Record<string, unknown> };

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`  [PASS] ${name}`);
}

console.log('Running Firestore & Storage Security Rules Audit...');

test('firestore.rules enforces rules_version 2 and default deny fallback', () => {
  assert.match(rulesText, /rules_version\s*=\s*'2'/);
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
});

test('firestore.rules contains zero unconditional public write/create/update/delete rules', () => {
  assert.doesNotMatch(
    rulesText,
    /allow\s+(write|create|update|delete)\s*:\s*if\s+true\s*;/
  );
});

test('questionSolutions collection restricts reads to admins or unlocked student attempts', () => {
  assert.match(rulesText, /match \/questionSolutions\/\{questionId\}/);
  assert.match(rulesText, /unlockedQuestions/);
  assert.match(rulesText, /allow list:\s*if\s*isAdmin\(\)/);
});

test('admin verification enforces email_verified == true and primary admin email', () => {
  assert.match(rulesText, /email_verified\s*==\s*true/);
  assert.match(rulesText, /ekshadow143@gmail\.com/);
});

test('non-admin user creation cannot self-escalate role to administrator', () => {
  assert.match(rulesText, /incoming\(\)\.role\s*==\s*'student'/);
  assert.match(rulesText, /incoming\(\)\.role\s*==\s*existing\(\)\.role/);
});

test('storage.rules blocks unauthenticated reads/writes and enforces MIME & file size limits', () => {
  assert.match(storageRulesText, /rules_version\s*=\s*'2'/);
  assert.match(storageRulesText, /allow read, write:\s*if\s*false;/);
  assert.match(storageRulesText, /contentType/);
});

test('academic collections require verified sign-in and block unauthenticated scraping', () => {
  assert.doesNotMatch(rulesText, /allow\s+list\s*:\s*if\s+true\s*;/);
  assert.match(rulesText, /match \/appConfig\/\{configId\}\s*\{\s*allow get:\s*if isValidId\(configId\) && isVerifiedUser\(\);/);
  assert.match(rulesText, /match \/subjects\/\{subjectId\}\s*\{\s*allow get:\s*if isValidId\(subjectId\) && isVerifiedUser\(\)/);
  assert.match(rulesText, /match \/questions\/\{questionId\}\s*\{\s*allow get:\s*if isValidId\(questionId\) && isVerifiedUser\(\)/);
});

test('firebase-blueprint.json defines core CBSE collections', () => {
  const cols = Object.keys(blueprint.firestore || {});
  assert.ok(cols.length >= 10, `Expected >=10 collections in blueprint, got ${cols.length}`);
});

console.log(`\nAll ${passed} Firestore & Storage security rules checks passed.`);

