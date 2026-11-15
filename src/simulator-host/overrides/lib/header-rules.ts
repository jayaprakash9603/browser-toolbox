import {
  DYNAMIC_RULE_BASE,
  RULESET_STRIP_CSP_AND_XFO,
  RULESET_STRIP_XFO_ONLY,
  SIM_PARAM,
} from '@msim/shared/constants'
import { acceptLanguage } from '@msim/shared/region'
import type { CspMode, Device } from '@msim/shared/types'

type Rule = chrome.declarativeNetRequest.Rule
type ResourceType = chrome.declarativeNetRequest.ResourceType

const UA_RESOURCE_TYPES = [
  'main_frame',
  'sub_frame',
  'script',
  'xmlhttprequest',
  'stylesheet',
  'image',
  'font',
  'media',
  'other',
] as ResourceType[]

export function frameUrl(url: string, device: Device, spoofUA: boolean, tag = false): string {
  if (!url || !(tag || (spoofUA && device.ua))) return url
  try {
    const tagged = new URL(url)
    tagged.searchParams.set(SIM_PARAM, device.id)
    return tagged.toString()
  } catch {
    return url
  }
}

export function spoofedDevices(devices: readonly Device[], spoofUA: boolean): Device[] {
  if (!spoofUA) return []
  const unique = new Map(devices.filter((d) => d.ua).map((d) => [d.id, d]))
  return [...unique.values()].sort((a, b) => a.id.localeCompare(b.id))
}

/** Room for rule ids above the base. Kept inside the unused 5_000_000 toolbox range. */
const RULE_ID_SPAN = 10_000

export function ruleIdFor(deviceId: string): number {
  let hash = 2166136261
  for (let i = 0; i < deviceId.length; i++) {
    hash = Math.imul(hash ^ deviceId.charCodeAt(i), 16777619)
  }
  return DYNAMIC_RULE_BASE + ((hash >>> 0) % RULE_ID_SPAN)
}

export function userAgentRules(devices: readonly Device[], language = ''): Rule[] {
  return devices.map((device) => ({
    id: ruleIdFor(device.id),
    priority: 1,
    action: {
      type: 'modifyHeaders' as chrome.declarativeNetRequest.RuleActionType,
      requestHeaders: [
        {
          header: 'user-agent',
          operation: 'set' as chrome.declarativeNetRequest.HeaderOperation,
          value: device.ua ?? '',
        },
        ...(language
          ? [
              {
                header: 'accept-language',
                operation: 'set' as chrome.declarativeNetRequest.HeaderOperation,
                value: acceptLanguage(language),
              },
            ]
          : []),
      ],
    },
    condition: {
      urlFilter: `${SIM_PARAM}=${device.id}`,
      resourceTypes: UA_RESOURCE_TYPES,
    },
  }))
}

export function rulesetChange(mode: CspMode): chrome.declarativeNetRequest.UpdateRulesetOptions {
  switch (mode) {
    case 'off':
      return { disableRulesetIds: [RULESET_STRIP_CSP_AND_XFO, RULESET_STRIP_XFO_ONLY] }
    case 'xfo-only':
      return {
        disableRulesetIds: [RULESET_STRIP_CSP_AND_XFO],
        enableRulesetIds: [RULESET_STRIP_XFO_ONLY],
      }
    case 'strip':
      return {
        disableRulesetIds: [RULESET_STRIP_XFO_ONLY],
        enableRulesetIds: [RULESET_STRIP_CSP_AND_XFO],
      }
  }
}
