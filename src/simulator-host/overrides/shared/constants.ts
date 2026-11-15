export {
  AGENT_STATUS_KEY,
  APP_NAME,
  COMPACT_SCALE,
  CUSTOM_DEVICE_LIMITS,
  MAX_OVERLAY_BYTES,
  MAX_PRESET_NAME_LENGTH,
  OVERLAY_TOKEN_KEY,
  RECORD_COMMAND,
  RETURN_PARAM,
  RULESET_STRIP_CSP_AND_XFO,
  RULESET_STRIP_XFO_ONLY,
  SIDE_PANEL_PATH,
  SIM_PARAM,
  SLOW_LOAD_MS,
  STORAGE_KEYS,
  TAB_SCROLL_PORT,
  TAB_SCROLL_SCRIPT,
  ZOOM_LEVELS,
} from '@msim-upstream/shared/constants'
export type { RecordTabMessage } from '@msim-upstream/shared/constants'

/** One Panel ships the simulator as its own extension page, not vendor's src/simulator/index.html. */
export const SIMULATOR_PATH = 'simulator.html'

/** Dynamic rule ids start here, clear of toolbox adblock/protection/interceptor ranges. */
export const DYNAMIC_RULE_BASE = 5_000_000
