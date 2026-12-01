// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'

import {
  advanceApplicationState,
  analyzeDocument,
  classifyButtonIntent,
  createInitialSession,
} from '@/core/jobDetection'

function makeDoc(html: string, title = 'Staff Engineer at Acme'): Document {
  const doc = document.implementation.createHTMLDocument(title)
  doc.body.innerHTML = html
  return doc
}

describe('application intent & submission state machine', () => {
  it('never marks a filled application form as submitted without explicit submit + confirmation evidence', () => {
    const doc = makeDoc(`
      <main>
        <h1>Staff Engineer</h1>
        <div data-company="true">Acme Corp</div>
        <div data-job-description="true">Build backend distributed services with Python, FastAPI, SQLAlchemy and cloud systems for millions of users globally.</div>
        <form>
          <label for="name">Full Name</label><input id="name" required value="Alex Rivera" />
          <label for="email">Email</label><input id="email" type="email" required value="alex@example.com" />
          <label for="phone">Phone Number</label><input id="phone" required value="+1 555 0100" />
          <label for="exp">Total Experience</label><input id="exp" value="7 years" />
          <label for="why">Why do you want to join?</label><textarea id="why">Great mission</textarea>
          <div class="resume-uploaded">alex-rivera-resume.pdf</div>
          <button type="submit">Submit Application</button>
        </form>
      </main>
    `)

    const snap = analyzeDocument(doc, 'https://boards.greenhouse.io/acme/jobs/12345')
    expect(snap.form.hasApplicationForm).toBe(true)
    expect(snap.form.resume.uploaded).toBe(true)
    expect(snap.form.resume.fileName).toBe('alex-rivera-resume.pdf')
    expect(snap.confidence.overallScore).toBeLessThanOrEqual(69)
    expect(snap.confidence.submissionConfidence).toBe(0)

    const session = createInitialSession(snap, 1000)
    const afterFill = advanceApplicationState(session, snap, { type: 'SNAPSHOT' }, 2000)
    expect(afterFill.session.state).toBe('FORM_COMPLETED')
    expect(afterFill.session.submittedAt).toBeNull()
  })

  it('tracks full lifecycle: viewing -> apply -> form -> resume -> multi-step -> submit -> modal confirmation with ID', () => {
    const jobDoc = makeDoc(`
      <main>
        <h1>Frontend Architect</h1>
        <div data-company="true">Linear</div>
        <div data-job-description="true">Architect high-speed web applications in TypeScript and React with real-time sync engines and local-first caches.</div>
        <button id="applyBtn">Apply Now</button>
      </main>
    `)
    const s0 = analyzeDocument(jobDoc, 'https://jobs.ashbyhq.com/linear/9001')
    let session = createInitialSession(s0, 1000)
    let step = advanceApplicationState(session, s0, { type: 'SNAPSHOT' }, 1000)
    expect(step.session.state).toBe('VIEWING_JOB')
    expect(step.event?.eventType).toBe('JOB_VIEWED')
    session = step.session

    // Click Apply Now
    const applyBtn = jobDoc.getElementById('applyBtn')!
    expect(classifyButtonIntent(applyBtn, s0.form)).toBe('OPEN_APPLY')
    step = advanceApplicationState(
      session,
      s0,
      { type: 'BUTTON_CLICK', buttonIntent: 'OPEN_APPLY', buttonText: 'Apply Now' },
      2000,
    )
    expect(step.session.state).toBe('APPLICATION_STARTED')
    session = step.session

    // Step 1 form in progress
    const step1Doc = makeDoc(`
      <main>
        <h1>Frontend Architect</h1>
        <p>Step 1 of 2</p>
        <form>
          <label for="n">Full Name</label><input id="n" required value="Jordan" />
          <label for="e">Email</label><input id="e" type="email" required value="jordan@example.com" />
          <button id="nextBtn" type="button">Save & Continue</button>
        </form>
      </main>
    `)
    const s1 = analyzeDocument(step1Doc, 'https://jobs.ashbyhq.com/linear/9001/application')
    expect(classifyButtonIntent(step1Doc.getElementById('nextBtn')!, s1.form)).toBe('NEXT_STEP')
    step = advanceApplicationState(
      session,
      s1,
      { type: 'BUTTON_CLICK', buttonIntent: 'NEXT_STEP', buttonText: 'Save & Continue' },
      3000,
    )
    expect(step.session.state).toBe('FORM_IN_PROGRESS')
    session = step.session

    // Step 2 resume uploaded + submit clicked
    const step2Doc = makeDoc(`
      <main>
        <h1>Frontend Architect</h1>
        <p>Step 2 of 2</p>
        <form>
          <label for="res">Upload Resume</label><input id="res" type="file" accept=".pdf" />
          <div class="upload-status">jordan-cv.pdf</div>
          <label for="auth">Work Authorization</label><input id="auth" type="checkbox" checked />
          <button id="submitBtn" type="submit">Submit Application</button>
        </form>
      </main>
    `)
    const s2 = analyzeDocument(step2Doc, 'https://jobs.ashbyhq.com/linear/9001/application?step=2')
    expect(classifyButtonIntent(step2Doc.getElementById('submitBtn')!, s2.form, true)).toBe('FINAL_SUBMIT')
    step = advanceApplicationState(
      session,
      s2,
      { type: 'BUTTON_CLICK', buttonIntent: 'FINAL_SUBMIT', buttonText: 'Submit Application' },
      4000,
    )
    expect(step.session.state).toBe('SUBMISSION_ATTEMPTED')
    session = step.session

    // Modal confirmation appears with Application ID
    const confirmDoc = makeDoc(`
      <main>
        <h1>Frontend Architect</h1>
        <div role="dialog">
          <h2>Thank you for applying!</h2>
          <p>Your application has been received. Application ID: APP-2026-88412</p>
        </div>
      </main>
    `)
    const s3 = analyzeDocument(confirmDoc, 'https://jobs.ashbyhq.com/linear/9001/confirmation', {
      submissionInteracted: true,
    })
    expect(s3.confirmation.strong).toBe(true)
    expect(s3.confirmation.surface).toBe('modal')
    expect(s3.confirmation.identifiers.applicationId).toBe('APP-2026-88412')
    expect(s3.confidence.submissionConfidence).toBeGreaterThanOrEqual(85)

    step = advanceApplicationState(session, s3, { type: 'SNAPSHOT' }, 6000)
    expect(step.session.state).toBe('CONFIRMED')
    expect(step.event?.eventType).toBe('CONFIRMATION_DETECTED')
    expect(step.event?.identifiers.applicationId).toBe('APP-2026-88412')
  })

  it('guards against validation errors after clicking submit', () => {
    const errDoc = makeDoc(`
      <main>
        <form>
          <label for="n">Full Name</label><input id="n" required aria-invalid="true" />
          <div role="alert">Please enter your required full name before submitting.</div>
          <button type="submit">Submit Application</button>
        </form>
      </main>
    `)
    const sErr = analyzeDocument(errDoc, 'https://boards.greenhouse.io/acme/jobs/77', {
      submissionInteracted: true,
    })
    let session = createInitialSession(sErr, 1000)
    session = advanceApplicationState(
      session,
      sErr,
      { type: 'BUTTON_CLICK', buttonIntent: 'FINAL_SUBMIT', buttonText: 'Submit Application' },
      2000,
    ).session
    const afterErr = advanceApplicationState(session, sErr, { type: 'SNAPSHOT' }, 3000)
    expect(afterErr.session.state).toBe('APPLICATION_FAILURE')
    expect(afterErr.event?.eventType).toBe('SUBMISSION_FAILED')
  })

  it('supports direct landing on a confirmation page', () => {
    const directConfirm = makeDoc(`
      <main>
        <h1>Application Confirmation</h1>
        <p>We have received your application for Data Scientist at Nova AI. Reference Number: REF-7721</p>
      </main>
    `, 'Application Confirmation - Nova AI')
    const snap = analyzeDocument(directConfirm, 'https://careers.nova-ai.com/apply/thank-you')
    const session = createInitialSession(snap, 1000)
    const next = advanceApplicationState(session, snap, { type: 'SNAPSHOT' }, 1500)
    expect(next.session.state).toBe('CONFIRMED')
    expect(next.event?.identifiers.referenceNumber).toBe('REF-7721')
  })

  it('marks a high-identity review Apply click as submitted without waiting for confirmation', () => {
    const reviewDoc = makeDoc(`
      <main>
        <h1>Backend Engineer</h1>
        <div data-company="true">Acme</div>
        <p>I consent to the processing of my information.</p>
        <button id="applyBtn">Apply</button>
      </main>
    `)
    const snap = analyzeDocument(
      reviewDoc,
      'https://careers.acme.com/jobs/4412/apply/abc/review',
    )
    expect(snap.classification).toBe('APPLICATION_REVIEW')
    expect(snap.form.wizard.isReviewStep).toBe(true)
    const applyBtn = reviewDoc.getElementById('applyBtn')!
    expect(
      classifyButtonIntent(applyBtn, snap.form, { pageUrl: snap.url, classification: snap.classification }),
    ).toBe('FINAL_SUBMIT')

    const session = createInitialSession(snap, 1000)
    session.confidence = {
      ...session.confidence,
      jobIdentityConfidence: 85,
    }
    const next = advanceApplicationState(
      {
        ...session,
        job: { ...session.job, jobTitle: 'Backend Engineer', companyName: 'Acme' },
        confidence: { ...session.confidence, jobIdentityConfidence: 85 },
      },
      {
        ...snap,
        job: { ...snap.job, jobTitle: 'Backend Engineer', companyName: 'Acme' },
        confidence: { ...snap.confidence, jobIdentityConfidence: 85 },
      },
      { type: 'BUTTON_CLICK', buttonIntent: 'FINAL_SUBMIT', buttonText: 'Apply' },
      2000,
    )
    expect(next.session.state).toBe('APPLICATION_SUBMITTED')
    expect(next.event?.eventType).toBe('APPLICATION_SUBMITTED')
  })
})
