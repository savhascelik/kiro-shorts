// Reads the length of a mono 16-bit PCM WAV from its header, the format of the
// demo pack's beat audio. Returns null for anything else. Never throws.

/** Length in milliseconds, or null when `bytes` is not a mono 16-bit PCM WAV. */
export function wavDurationMs(bytes: ArrayBuffer): number | null {
  if (bytes.byteLength < 44) return null;
  const view = new DataView(bytes);
  const tag = (at: number): string => String.fromCharCode(view.getUint8(at), view.getUint8(at + 1), view.getUint8(at + 2), view.getUint8(at + 3));
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE" || tag(12) !== "fmt ") return null;
  const format = view.getUint16(20, true);
  const channels = view.getUint16(22, true);
  const rate = view.getUint32(24, true);
  const bits = view.getUint16(34, true);
  if (format !== 1 || channels !== 1 || bits !== 16 || rate === 0 || tag(36) !== "data") return null;
  const dataBytes = Math.min(view.getUint32(40, true), bytes.byteLength - 44);
  return Math.round((dataBytes / 2 / rate) * 1000);
}
