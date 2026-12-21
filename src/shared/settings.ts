export interface Settings { width: number; height: number; rotateKey: string; disabledSites: string[]; skipSeconds: number }

export const DEFAULTS: Settings = { width: 480, height: 270, rotateKey: 'r', disabledSites: [], skipSeconds: 5 }

export async function loadSettings(): Promise<Settings> {
  // Passing defaults as the keys object fills in whatever is missing.
  return (await chrome.storage.local.get({ ...DEFAULTS })) as Settings
}

export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  await chrome.storage.local.set(patch)
}

export function toggleSite(disabled: string[], host: string, on: boolean): string[] {
  const rest = disabled.filter(h => h !== host)
  return on ? rest : [...rest, host]
}
