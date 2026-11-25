import { registerBackendHandlers } from './handlers'
import { bootstrapBackend, registerBackendAlarms } from './runtime'

export function registerBackend(): void {
  registerBackendHandlers()
  registerBackendAlarms()
  void bootstrapBackend()
}