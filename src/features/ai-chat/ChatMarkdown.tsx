import { useMemo } from 'react'

import { markdownToHtml } from '@/shared/lib/markdown'
import { cn } from '@/shared/utils/cn'

const CHAT_PROSE = [
  'text-[15px] leading-7 text-foreground',
  '[&_p]:mb-3 [&_p:last-child]:mb-0',
  '[&_h1]:mb-2 [&_h1]:text-xl [&_h1]:font-semibold [&_h1]:tracking-tight',
  '[&_h2]:mt-4 [&_h2]:mb-2 [&_h2]:text-base [&_h2]:font-semibold',
  '[&_h3]:mt-4 [&_h3]:mb-1.5 [&_h3]:text-sm [&_h3]:font-semibold [&_h3]:tracking-tight',
  '[&_h3:first-child]:mt-0',
  '[&_ul]:my-2 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5',
  '[&_ol]:my-2 [&_ol]:list-decimal [&_ol]:space-y-1.5 [&_ol]:pl-5',
  '[&_li]:leading-relaxed [&_li]:marker:text-muted-foreground',
  '[&_strong]:font-semibold',
  '[&_em]:italic',
  '[&_blockquote]:my-3 [&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground',
  '[&_code]:rounded-md [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.85em]',
  '[&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-muted [&_pre]:p-3',
  '[&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:text-[13px]',
  '[&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2',
  '[&_hr]:my-4 [&_hr]:border-border',
].join(' ')

export function ChatMarkdown({ content, className }: { content: string; className?: string }) {
  const html = useMemo(() => markdownToHtml(content), [content])
  return (
    <div className={cn(CHAT_PROSE, className)} dangerouslySetInnerHTML={{ __html: html }} />
  )
}
