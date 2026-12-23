// "mp4", "webm"… from a video address, or '' when the address doesn't say.
export const fileType = (url: string) => new URL(url).pathname.match(/\.(mp4|m4v|webm|mov|mkv|ogv|ogg)$/i)?.[1].toLowerCase() ?? ''
