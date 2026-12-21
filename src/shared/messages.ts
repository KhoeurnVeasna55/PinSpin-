// Messages between the toolbar popup and the content script in the active tab.
export type PopupMessage = { type: 'list' } | { type: 'show'; index: number }

export interface VideoInfo { index: number; label: string; playing: boolean }
export interface ListReply { host: string; supported: boolean; videos: VideoInfo[] }
