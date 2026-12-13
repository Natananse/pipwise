const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { local } = require('./support/local.cjs');

test('invitations use the same public link without reading account or device identifiers', () => {
  const invitations = [];
  const react = {
    createElement: (type, props, ...children) => ({ type, props, children }),
    useState: value => [value, () => {}],
  };
  const { ReferralCard } = local({
    react: { default: react, ...react },
    'react-native': {
      Platform: { OS: 'android' }, Pressable: 'Pressable',
      Share: { share: async content => invitations.push(content) },
    },
    '../lib/theme': { fonts: {} },
    './design': {},
    './reference': { referenceColors: {} },
  })('src/components/ReferralCard');
  const card = ReferralCard({});
  card.children.find(child => child?.type === 'Pressable').props.onPress();
  assert.equal(invitations.length, 1);
  assert.equal(invitations[0].message, 'Build confidence with virtual trading on PipWise. Open pipwise://onboarding');
});

test('the free build has no purchase SDK, paywall route or billing permission', () => {
  const { dependencies } = require('../package.json');
  assert.equal(dependencies['react-native-purchases'], undefined);
  assert.doesNotMatch(fs.readFileSync('pnpm-lock.yaml', 'utf8'), /react-native-purchases|@revenuecat\//i);
  assert.equal(fs.existsSync('src/app/paywall.tsx'), false);
  assert.ok(require('../app.json').expo.android.blockedPermissions.includes('com.android.vending.BILLING'));
});

test('the release policy matches the in-app policy, including AI reporting and local data loss', () => {
  const { legalDetails, privacySections } = local()('src/lib/legal');
  const policy = [
    '# PipWise Privacy Policy',
    'Effective ' + legalDetails.effectiveDate,
    ...privacySections.flatMap(({ title, paragraphs }) => ['## ' + title, ...paragraphs]),
  ].join('\n\n');
  assert.equal(fs.readFileSync('docs/PRIVACY_POLICY_DRAFT.md', 'utf8').replaceAll('\r\n', '\n').trim(), policy);
  assert.match(policy, /Report AI response/);
  assert.match(policy, /cloud backup and automatic device transfer/);
  assert.doesNotMatch(policy, /RevenueCat|subscriptions?|purchase history/i);
});
