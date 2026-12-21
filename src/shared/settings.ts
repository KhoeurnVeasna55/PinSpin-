export interface Settings { width: number; height: number; rotateKey: string }

export const DEFAULTS: Settings = { width: 480, height: 270, rotateKey: 'r' }

export async function loadSettings(): Promise<Settings> {
  // Passing defaults as the keys object fills in whatever is missing.
  return (await chrome.storage.local.get({ ...DEFAULTS })) as Settings
}

export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  await chrome.storage.local.set(patch)
}
