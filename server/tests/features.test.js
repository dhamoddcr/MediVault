/**
 * Self-contained Integration Test Suite for MediVault Feature Updates:
 * 1. AI Health Guidance Assistant (Symptoms, Emergency Red Flags, Allergies/Interactions, Specialists, Safety Disclaimer)
 * 2. Doctor QR Code Scanner (Non-guessable Token, Zero PII in QR, Scan->Consent Flow, Rotation & Revocation, Audit)
 * 3. MediVault Global Health News & Updates (9 Categories, Live Trusted Feeds, Bookmarks, Gemini AI Summary & Translation)
 */
import assert from 'node:assert/strict';
import http from 'node:http';
import app from '../src/app.js';
import prisma from '../src/config/database.js';

let server;
let BASE;

async function req(path, { method = 'GET', token = null, body = null } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, data: json };
}

async function runTests() {
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  BASE = `http://localhost:${server.address().port}/api/v1`;

  const suffix = Date.now();
  const patEmail = `qa.patient.${suffix}@example.com`;
  let createdUserId = null;

  try {
    // Login seeded doctor
    const docLogin = await req('/auth/login', {
      method: 'POST',
      body: { email: 'dr.sharma@apollo.com', password: 'Doctor@123456' },
    });
    assert.equal(docLogin.status, 200);
    const docToken = docLogin.data.data.token;

    // Register temporary test patient
    const patReg = await req('/auth/register', {
      method: 'POST',
      body: {
        firstName: 'Aarav',
        lastName: 'Verma',
        email: patEmail,
        password: 'Password@123',
        dateOfBirth: '1991-03-20',
        gender: 'MALE',
        bloodGroup: 'O+',
        city: 'Bengaluru',
        state: 'Karnataka',
      },
    });
    assert.equal(patReg.status, 201);
    const patToken = patReg.data.data.token;
    const patHealthId = patReg.data.data.user.patient.healthId;
    createdUserId = patReg.data.data.user.id;

    // ─── FEATURE 1: AI HEALTH GUIDANCE ASSISTANT ──────────────────────
    const allergyRes = await req('/assistant/allergies', {
      method: 'POST',
      token: patToken,
      body: { allergen: 'Penicillin', reaction: 'Hives', severity: 'SEVERE' },
    });
    assert.equal(allergyRes.status, 201);

    const medGuidance = await req('/assistant/guidance', {
      method: 'POST',
      token: patToken,
      body: {
        mode: 'MEDICINE_INFO',
        medicineName: 'Amoxicillin 500mg',
        message: 'Is this medicine safe with my allergies?',
      },
    });
    assert.equal(medGuidance.status, 200);
    assert.ok(medGuidance.data.data.allergyInteractionAlerts.length > 0, 'Should flag Penicillin-Amoxicillin cross-sensitivity');
    assert.ok(medGuidance.data.data.disclaimer.includes('not constitute a medical diagnosis'));
    assert.ok(medGuidance.data.data.recommendedSpecialists.length > 0);

    const emergencyGuidance = await req('/assistant/guidance', {
      method: 'POST',
      token: patToken,
      body: {
        mode: 'SYMPTOM_GUIDANCE',
        symptoms: 'Severe chest pain and difficulty breathing since 15 minutes',
      },
    });
    assert.equal(emergencyGuidance.status, 200);
    assert.equal(emergencyGuidance.data.data.isEmergency, true);
    assert.ok(emergencyGuidance.data.data.recommendedSpecialists.includes('Cardiologist'));
    console.log('✅ PASS: Feature 1 — AI Health Guidance Assistant (allergies, interactions, emergency red flags, safety disclaimers)');

    // ─── FEATURE 2: DOCTOR QR CODE SCANNER ────────────────────────────
    const qrGet = await req('/patients/qr-token', { token: patToken });
    assert.equal(qrGet.status, 200);
    const qrPayloadObj = JSON.parse(qrGet.data.data.qrPayload);
    assert.ok(qrPayloadObj.qrToken && qrPayloadObj.qrToken.length >= 64);
    assert.equal(qrPayloadObj.healthId, undefined, 'QR payload must contain zero PII / Health ID');
    assert.equal(qrPayloadObj.name, undefined, 'QR payload must contain zero patient names');

    const qrScan = await req('/patients/qr-scan', {
      method: 'POST',
      token: docToken,
      body: { qrData: qrGet.data.data.qrPayload },
    });
    assert.equal(qrScan.status, 200);
    assert.equal(qrScan.data.data.verified, true);
    assert.equal(qrScan.data.data.accessGrantedByScan, false, 'Scanning alone must NEVER grant medical record access');
    assert.equal(qrScan.data.data.patient.healthId, patHealthId);

    // Doctor submits consent access request after QR identification -> Patient approves
    const accessReq = await req('/access-requests', {
      method: 'POST',
      token: docToken,
      body: { patientHealthId: patHealthId, purpose: 'QR Verified OPD Visit', categories: ['ALL'] },
    });
    assert.equal(accessReq.status, 201);

    const approveReq = await req(`/access-requests/${accessReq.data.data.id}/respond`, {
      method: 'POST',
      token: patToken,
      body: { action: 'APPROVE' },
    });
    assert.equal(approveReq.status, 200);

    // Token rotation invalidates old token; Revocation blocks scanning
    const qrRotate = await req('/patients/qr-token/rotate', {
      method: 'POST',
      token: patToken,
      body: { expiresInMinutes: 30 },
    });
    assert.equal(qrRotate.status, 201);

    const oldTokenScan = await req('/patients/qr-scan', {
      method: 'POST',
      token: docToken,
      body: { qrData: qrGet.data.data.qrPayload },
    });
    assert.equal(oldTokenScan.status, 401, 'Old rotated token must be rejected');

    const qrRevoke = await req('/patients/qr-token/revoke', { method: 'PATCH', token: patToken });
    assert.equal(qrRevoke.status, 200);

    const revokedScan = await req('/patients/qr-scan', {
      method: 'POST',
      token: docToken,
      body: { qrData: qrRotate.data.data.qrPayload },
    });
    assert.equal(revokedScan.status, 401, 'Revoked token must be rejected');

    // Permanent Health ID QR scan (used by PatientDashboard card) also verifies identity without granting access
    const permScan = await req('/patients/qr-scan', {
      method: 'POST',
      token: docToken,
      body: { qrData: JSON.stringify({ platform: 'MediVault', healthId: patHealthId }) },
    });
    assert.equal(permScan.status, 200);
    assert.equal(permScan.data.data.verified, true);
    assert.equal(permScan.data.data.accessGrantedByScan, false);
    assert.equal(permScan.data.data.patient.healthId, patHealthId);

    // Lab Tech / Hospital staff can also scan the permanent QR to auto-fill Health ID for file uploads
    const labLogin = await req('/auth/login', {
      method: 'POST',
      body: { email: 'lab.tech@apollo.com', password: 'LabTech@123456' },
    });
    assert.equal(labLogin.status, 200);
    const labScan = await req('/patients/qr-scan', {
      method: 'POST',
      token: labLogin.data.data.token,
      body: { qrData: JSON.stringify({ platform: 'MediVault', healthId: patHealthId }) },
    });
    assert.equal(labScan.status, 200);
    assert.equal(labScan.data.data.verified, true);
    assert.equal(labScan.data.data.accessGrantedByScan, false);
    assert.equal(labScan.data.data.patient.healthId, patHealthId);
    console.log('✅ PASS: Feature 2 — Doctor & Staff QR Code Scanner (opaque token + permanent QR, scan-only isolation, consent flow, rotation, revocation)');

    // ─── FEATURE 3: GLOBAL HEALTH NEWS & UPDATES ──────────────────────
    const cats = await req('/news/categories', { token: patToken });
    assert.equal(cats.status, 200);
    assert.equal(cats.data.data.length, 9);

    const newsRes = await req('/news?category=Disease%20Outbreak%20Alerts&limit=5', { token: docToken });
    assert.equal(newsRes.status, 200);
    assert.ok(Array.isArray(newsRes.data.data.articles));
    if (newsRes.data.data.articles.length > 0) {
      const sample = newsRes.data.data.articles[0];
      assert.ok(sample.title && sample.url && sample.sourceName);
      assert.equal(sample.isOfficial, true);
    }

    const bmCreate = await req('/news/bookmarks', {
      method: 'POST',
      token: patToken,
      body: {
        url: 'https://www.who.int/emergencies/disease-outbreak-news',
        title: 'WHO Disease Outbreak News Portal',
        category: 'Disease Outbreak Alerts',
        sourceName: 'World Health Organization (WHO)',
        isOfficial: true,
      },
    });
    assert.equal(bmCreate.status, 201);

    const bmList = await req('/news/bookmarks', { token: patToken });
    assert.equal(bmList.status, 200);
    assert.ok(bmList.data.data.some((b) => b.id === bmCreate.data.data.id));

    const bmDel = await req(`/news/bookmarks/${bmCreate.data.data.id}`, {
      method: 'DELETE',
      token: patToken,
    });
    assert.equal(bmDel.status, 200);

    const aiNews = await req('/news/ai-summary', {
      method: 'POST',
      token: docToken,
      body: {
        title: 'WHO issues seasonal respiratory virus surveillance guidance',
        summary: 'Clinicians are advised to monitor severe acute respiratory infections.',
        sourceName: 'World Health Organization (WHO)',
        url: 'https://www.who.int/news',
        targetLanguage: 'Kannada',
      },
    });
    assert.equal(aiNews.status, 200);
    assert.equal(aiNews.data.data.targetLanguage, 'Kannada');
    assert.ok(aiNews.data.data.disclaimer.toLowerCase().includes('not personal medical advice'));
    console.log('✅ PASS: Feature 3 — MediVault Global Health News & Updates (9 categories, live WHO feeds, bookmarks, Kannada AI summary)');

    console.log('\n🎉 ALL 3 NEW FEATURE INTEGRATION SUITES PASSED!');
  } finally {
    // Cleanup temporary test patient & related records cleanly
    if (createdUserId) {
      const patient = await prisma.patient.findUnique({ where: { userId: createdUserId } });
      if (patient) {
        await prisma.notification.deleteMany({ where: { patientId: patient.id } });
        await prisma.consent.deleteMany({ where: { patientId: patient.id } });
        await prisma.accessRequest.deleteMany({ where: { patientId: patient.id } });
        await prisma.allergy.deleteMany({ where: { patientId: patient.id } });
        await prisma.qrIdentityToken.deleteMany({ where: { patientId: patient.id } });
      }
      await prisma.newsBookmark.deleteMany({ where: { userId: createdUserId } });
      await prisma.auditEvent.deleteMany({ where: { userId: createdUserId } });
      await prisma.user.delete({ where: { id: createdUserId } }).catch(() => {});
    }
    server?.close();
    await prisma.$disconnect();
  }
}

runTests().catch((err) => {
  console.error('❌ FEATURE TEST FAILED:', err);
  process.exit(1);
});
