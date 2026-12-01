/** Bot player ids look like "bot:normal:2". */
export function isBotId(id: string): boolean {
  return id.startsWith("bot:");
}
