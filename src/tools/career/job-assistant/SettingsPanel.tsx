import { EmailAccountsSection } from './email/EmailAccountsSection'

export function SettingsPanel() {
  return (
    <div className="space-y-4 p-4 text-sm">
      <p className="font-medium text-foreground">Job Assistant settings</p>
      <p className="text-muted-foreground">
        Connect optional backend modules for discovery, email and AI. Autofill sync uses your profile tab.
      </p>
      <EmailAccountsSection />
    </div>
  )
}