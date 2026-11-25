import { BriefcaseIcon } from 'lucide-react'

import { defineFeature } from '@/core/features/contribution'
import { defineTool } from '@/core/registry'

const enabled = import.meta.env.VITE_FEATURE_JOB_ASSISTANT !== 'false'

const jobAssistant = defineTool({
  id: 'career.job-assistant',
  name: 'Job Assistant',
  description: 'Track applications, jobs and your career profile on your backend.',
  category: 'career',
  icon: BriefcaseIcon,
  keywords: ['jobs', 'applications', 'career', 'kanban', 'resume'],
  route: '/career/job-assistant',
  homeSection: 'career',
  capabilities: ['SIDE_PANEL'],
  requires: { backend: true, auth: 'authenticated', capability: 'job_assistant.applications' },
  status: enabled ? 'active' : 'disabled',
  loader: () => import('@/tools/career/job-assistant/Tool'),
})

export default defineFeature({
  id: 'job_assistant',
  version: '1',
  requires: { backend: true, auth: 'authenticated' },
  features: ['applications', 'kanban', 'discovery', 'dashboard', 'email_sync'],
  tools: enabled ? [jobAssistant] : [],
})