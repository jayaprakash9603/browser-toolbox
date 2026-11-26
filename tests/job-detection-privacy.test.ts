// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'

import {
  advanceApplicationState,
  analyzeDocument,
  buildSanitizedAiPayload,
  createInitialSession,
} from '@/core/jobDetection'

describe('job detection privacy guarantees', () => {
  it('never captures passwords, OTPs, payment details, gov IDs, or personal field values', () => {
    const doc = document.implementation.createHTMLDocument('Apply at Acme')
    doc.body.innerHTML = `
      <main>
        <h1>Backend Engineer</h1>
        <p>Contact recruiter@acme.com or +1-555-867-5309. Token eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.payload.sig</p>
        <form>
          <label for="name">Full Name</label><input id="name" value="Jane SecretName" required />
          <label for="email">Email</label><input id="email" type="email" value="jane.private@gmail.com" required />
          <label for="pw">Password</label><input id="pw" type="password" value="SuperSecretPass!99" />
          <label for="otp">OTP Verification Code</label><input id="otp" autocomplete="one-time-code" value="482910" />
          <label for="ssn">Social Security Number</label><input id="ssn" name="ssn" value="123-45-6789" />
          <label for="aadhaar">Aadhaar Number</label><input id="aadhaar" name="aadhaar" value="999988887777" />
          <label for="pan">PAN Number</label><input id="pan" name="pan_card" value="ABCDE1234F" />
          <label for="cc">Card Number</label><input id="cc" autocomplete="cc-number" value="4111222233334444" />
          <label for="cv">Upload Resume</label><input id="cv" type="file" accept=".pdf" />
        </form>
      </main>
    `

    const snapshot = analyzeDocument(doc, 'https://boards.greenhouse.io/acme/jobs/101')
    const session = createInitialSession(snapshot, 1000)
    const { event } = advanceApplicationState(session, snapshot, { type: 'SNAPSHOT' }, 2000)
    const serializedEvent = JSON.stringify({ snapshot, event })

    // Sensitive fields must be excluded completely from metadata
    const labels = snapshot.form.fields.map((f) => f.label.toLowerCase())
    expect(labels.some((l) => l.includes('password'))).toBe(false)
    expect(labels.some((l) => l.includes('otp'))).toBe(false)
    expect(labels.some((l) => l.includes('social security'))).toBe(false)
    expect(labels.some((l) => l.includes('aadhaar'))).toBe(false)
    expect(labels.some((l) => l.includes('pan'))).toBe(false)
    expect(labels.some((l) => l.includes('card number'))).toBe(false)

    // Personal form values must NEVER appear anywhere in emitted telemetry
    expect(serializedEvent).not.toContain('Jane SecretName')
    expect(serializedEvent).not.toContain('jane.private@gmail.com')
    expect(serializedEvent).not.toContain('SuperSecretPass!99')
    expect(serializedEvent).not.toContain('482910')
    expect(serializedEvent).not.toContain('123-45-6789')
    expect(serializedEvent).not.toContain('999988887777')
    expect(serializedEvent).not.toContain('ABCDE1234F')
    expect(serializedEvent).not.toContain('4111222233334444')

    // AI payload must redact emails, phone numbers, and JWT-like tokens
    const aiPayload = buildSanitizedAiPayload(doc, snapshot)
    const serializedAi = JSON.stringify(aiPayload)
    expect(serializedAi).not.toContain('recruiter@acme.com')
    expect(serializedAi).not.toContain('555-867-5309')
    expect(serializedAi).not.toContain('eyJhbGci')
    expect(serializedAi).not.toContain('Jane SecretName')
  })
})
