/**
 * MediVault Complete End-to-End Integration & Security Test Suite
 * Tests Auth, RBAC, Patient Identity, Organizations, Clinical Records,
 * Timeline, Consent, Duplicate Detection, AI Summary, Notifications, and Audit.
 */
import assert from 'node:assert/strict';

const BASE = 'http://localhost:5000/api/v1';

async function api(path, { method = 'GET', token = null, body = null, isForm = false } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body && !isForm) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, data: json };
}

async function login(email, password) {
  const res = await api('/auth/login', { method: 'POST', body: { email, password } });
  assert.equal(res.status, 200, `Login failed for ${email}: ${JSON.stringify(res.data)}`);
  return res.data.data;
}

async function runSuite() {
  let passed = 0;
  const check = (name, fn) =>
    fn().then(() => {
      passed++;
      console.log(`✅ PASS: ${name}`);
    });

  await check('1. API Health Check', async () => {
    const res = await api('/health');
    assert.equal(res.status, 200);
    assert.equal(res.data.success, true);
  });

  await check('2. Unauthenticated Access Rejected (401)', async () => {
    const res = await api('/auth/me');
    assert.equal(res.status, 401);
  });

  const pat = await login('ramesh.patel@example.com', 'Password@123');
  const apolloDoc = await login('dr.sharma@apollo.com', 'Doctor@123456');
  const aiimsDoc = await login('dr.neha@aiimsdelhi.example.com', 'Doctor@123456');
  const admin = await login('admin@medivault.com', 'Admin@123456');
  const healthId = pat.user.patient.healthId;

  await check('3. Permanent Health ID Format & Public QR Verification', async () => {
    assert.match(healthId, /^MV-[23456789A-HJ-NP-Z]{4}-[23456789A-HJ-NP-Z]{4}$/);
    const res = await api(`/patients/verify/${healthId}`);
    assert.equal(res.status, 200);
    assert.equal(res.data.data.verified, true);
    assert.equal(res.data.data.diagnoses, undefined); // Must never expose medical data
  });

  await check('4. RBAC Enforcement (Patient Blocked from Search & Admin; Doctor Blocked from Lab Upload)', async () => {
    const searchDeny = await api(`/patients/search?q=${healthId}`, { token: pat.token });
    assert.equal(searchDeny.status, 403);

    const adminDeny = await api('/admin/stats', { token: pat.token });
    assert.equal(adminDeny.status, 403);

    const labDeny = await api('/laboratory', {
      method: 'POST',
      token: apolloDoc.token,
      body: { patientHealthId: healthId, category: 'Hematology', testName: 'CBC', testDate: '2026-11-29', performedBy: 'Doc' },
    });
    assert.equal(labDeny.status, 403);
  });

  await check('5. Patient Duplicate Identity Detection', async () => {
    const res = await api('/patients/detect-duplicate', {
      method: 'POST',
      token: apolloDoc.token,
      body: { firstName: 'Ramesh', lastName: 'Patel', dateOfBirth: '1988-06-15' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.data.duplicateDetected, true);
    assert.equal(res.data.data.riskLevel, 'HIGH');
  });

  await check('6. Patient Lifetime Timeline & Lab Comparison', async () => {
    const res = await api('/medical-records/my-history', { token: pat.token });
    assert.equal(res.status, 200);
    assert.ok(res.data.data.stats.totalRecords >= 5);

    const cmp = await api(`/medical-records/patient/${healthId}/compare?test=CBC`, { token: pat.token });
    assert.equal(cmp.status, 200);
    assert.ok(cmp.data.data.reportsCount >= 2);
  });

  await check('7. Cross-Hospital Isolation & Consent Lifecycle (Request -> Approve -> Category Scope -> Revoke)', async () => {
    const before = await api(`/medical-records/patient/${healthId}`, { token: aiimsDoc.token });
    assert.equal(before.data.data.accessScope.hasCrossHospitalConsent, false);
    assert.equal(before.data.data.timeline.length, 0);

    const req = await api('/access-requests', {
      method: 'POST',
      token: aiimsDoc.token,
      body: { patientHealthId: healthId, purpose: 'E2E Consent Test', categories: ['LAB_REPORT'] },
    });
    assert.equal(req.status, 201);

    const approve = await api(`/access-requests/${req.data.data.id}/respond`, {
      method: 'POST',
      token: pat.token,
      body: { action: 'APPROVE' },
    });
    assert.equal(approve.status, 200);
    const consentId = approve.data.data.consent.id;

    const during = await api(`/medical-records/patient/${healthId}`, { token: aiimsDoc.token });
    assert.equal(during.data.data.accessScope.hasCrossHospitalConsent, true);
    assert.ok(during.data.data.timeline.length > 0);
    assert.ok(during.data.data.timeline.every((t) => t.recordType === 'LAB_REPORT'));

    const revoke = await api(`/consents/${consentId}/revoke`, { method: 'PATCH', token: pat.token });
    assert.equal(revoke.status, 200);

    const after = await api(`/medical-records/patient/${healthId}`, { token: aiimsDoc.token });
    assert.equal(after.data.data.accessScope.hasCrossHospitalConsent, false);
    assert.equal(after.data.data.timeline.length, 0);
  });

  await check('8. Intelligent Duplicate Test Detection & AI Summary', async () => {
    const dup = await api('/medical-records/check-duplicate-test', {
      method: 'POST',
      token: apolloDoc.token,
      body: { patientHealthId: healthId, testName: 'CBC', lookbackDays: 30 },
    });
    assert.equal(dup.status, 200);
    assert.equal(dup.data.data.duplicateFound, true);

    const ai = await api(`/medical-records/patient/${healthId}/ai-summary`, {
      method: 'POST',
      token: apolloDoc.token,
    });
    assert.equal(ai.status, 200);
    assert.ok(ai.data.data.summary.length > 20);
    assert.ok(ai.data.data.disclaimer.includes('review'));
  });

  await check('9. Notifications, Super Admin Stats & Audit Trail', async () => {
    const notif = await api('/notifications', { token: pat.token });
    assert.equal(notif.status, 200);
    assert.ok(notif.data.data.notifications.length > 0);

    const stats = await api('/admin/stats', { token: admin.token });
    assert.equal(stats.status, 200);
    assert.ok(stats.data.data.verifiedOrganizations >= 2);

    const audit = await api('/audit?limit=10', { token: admin.token });
    assert.equal(audit.status, 200);
    assert.ok(audit.data.data.length > 0);
  });

  console.log(`\n🎉 ALL ${passed}/9 END-TO-END TEST SUITES PASSED!`);
}

runSuite().catch((err) => {
  console.error('❌ TEST FAILED:', err);
  process.exit(1);
});
