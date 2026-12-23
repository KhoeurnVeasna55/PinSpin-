// Messages between the toolbar popup and the content script in the active tab.
export type PopupMessage = { type: 'list' } | { type: 'show'; index: number }

export interface VideoInfo { index: number; label: string; playing: boolean }
export interface ListReply { host: string; supported: boolean; videos: VideoInfo[] }

// To the background script. The reply is '' or what went wrong.
export interface DownloadMessage { type: 'download'; url: string; title: string; fileType?: string }
export interface TrimReadyMessage { type: 'trim-ready' } // open the hidden page that cuts videos

// Between the floating window and that hidden page, over a port named "trim". Times are seconds.
export interface TrimRequest { url: string; a: number; b: number; title: string }
export type TrimReply = { progress: number } | { done: string }
