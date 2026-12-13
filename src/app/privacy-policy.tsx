import React from 'react';
import { LegalPage, PrivacySections } from '../components/LegalPage';
import { legalDetails } from '../lib/legal';

export default function PrivacyPolicy() {
  return <LegalPage title="Privacy policy" subtitle={`Effective ${legalDetails.effectiveDate} · PipWise account and practice information`}>
    <PrivacySections />
  </LegalPage>;
}
