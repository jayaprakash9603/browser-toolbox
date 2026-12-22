import { useTranslation } from 'react-i18next'

import { TechStackPanel } from '@/features/tech-stack/components/TechStackView'
import { techExportMenuItems } from '@/features/tech-stack/exportMenuItems'
import { useTechScan } from '@/features/tech-stack/useTechScan'
import { ToolPage } from '@/shared/components/ToolPage'

import { useWebTool } from '../_shared'

export default function TechStackTool() {
  const { t } = useTranslation()
  const tool = useWebTool('web.tech-stack')
  const tech = useTechScan()
  const menuItems = techExportMenuItems(tech.state, {
    csv: t('techStack.exportCsv'),
    json: t('techStack.exportJson'),
  })

  return (
    <ToolPage tool={tool} contentClassName="overflow-hidden p-0" menuItems={menuItems}>
      <TechStackPanel tech={tech} />
    </ToolPage>
  )
}
