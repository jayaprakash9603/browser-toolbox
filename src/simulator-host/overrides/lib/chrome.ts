import { assetUrl } from '@msim-upstream/lib/chrome'

export { assetUrl }

export function logoUrl(): string {
  return assetUrl('icons/icon128.png')
}
