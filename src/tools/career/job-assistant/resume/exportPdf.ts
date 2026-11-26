import { jsPDF } from 'jspdf'

import type { ResumeStructuredProfile } from '../api'

/**
 * Generates a clean, ATS-friendly single-column PDF directly in the browser
 * (no tables, no multi-column traps, standard Helvetica font).
 */
export function exportResumeAsAtsPdf(
  profile: ResumeStructuredProfile,
  rawText: string | undefined,
  filenameBase: string,
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' })
  const marginX = 48
  const maxWidth = 612 - marginX * 2
  let y = 52

  const ensurePage = (needed = 24) => {
    if (y + needed > 748) {
      doc.addPage()
      y = 52
    }
  }

  const writeHeading = (text: string) => {
    ensurePage(30)
    y += 8
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.setTextColor(25, 35, 55)
    doc.text(text.toUpperCase(), marginX, y)
    y += 4
    doc.setDrawColor(190, 198, 210)
    doc.line(marginX, y, marginX + maxWidth, y)
    y += 14
  }

  const writeParagraph = (text: string, fontSize = 10) => {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(fontSize)
    doc.setTextColor(35, 35, 40)
    const lines = doc.splitTextToSize(text, maxWidth) as string[]
    for (const line of lines) {
      ensurePage(fontSize + 5)
      doc.text(line, marginX, y)
      y += fontSize + 4
    }
  }

  // Header
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  doc.setTextColor(15, 23, 42)
  doc.text(profile.full_name || 'Candidate Resume', marginX, y)
  y += 18

  const contact = [profile.email, profile.phone, profile.location, profile.linkedin, profile.github]
    .filter(Boolean)
    .join('  |  ')
  if (contact) {
    writeParagraph(contact, 9)
    y += 4
  }

  if (profile.career_summary) {
    writeHeading('Summary')
    writeParagraph(profile.career_summary)
  }

  const techSkills = profile.technical_skills ?? profile.skills ?? []
  const softSkills = profile.soft_skills ?? []
  if (techSkills.length > 0 || softSkills.length > 0) {
    writeHeading('Skills')
    if (techSkills.length > 0) {
      writeParagraph(`Technical: ${techSkills.join(', ')}`)
    }
    if (softSkills.length > 0) {
      writeParagraph(`Core & Leadership: ${softSkills.join(', ')}`)
    }
  }

  const roles = profile.previous_roles ?? []
  const history = profile.employment_history ?? []
  if (roles.length > 0 || history.length > 0) {
    writeHeading('Experience')
    for (const role of roles) {
      writeParagraph(`• ${role}`)
    }
    for (const entry of history) {
      const text = typeof entry === 'string' ? entry : entry.description || ''
      if (text) writeParagraph(text)
    }
  }

  const projects = profile.projects ?? []
  if (projects.length > 0) {
    writeHeading('Projects')
    for (const proj of projects) {
      const text =
        typeof proj === 'string'
          ? proj
          : [proj.title, proj.description].filter(Boolean).join(' — ')
      if (text) writeParagraph(`• ${text}`)
    }
  }

  const education = profile.education ?? []
  if (education.length > 0) {
    writeHeading('Education')
    for (const edu of education) writeParagraph(`• ${edu}`)
  }

  const certs = profile.certifications ?? []
  if (certs.length > 0) {
    writeHeading('Certifications')
    for (const cert of certs) writeParagraph(`• ${cert}`)
  }

  if (!profile.career_summary && techSkills.length === 0 && rawText) {
    writeHeading('Resume Content')
    writeParagraph(rawText)
  }

  const safeName = (filenameBase || 'resume').replace(/[^a-zA-Z0-9._-]+/g, '_')
  doc.save(`${safeName}.pdf`)
}
