// Reads the JSON payload Kiro pipes into a command hook. Resolves "" on a TTY,
// resolves whatever arrived after the timeout, and never rejects.
export const STDIN_TIMEOUT_MS = 3000;
export function readStdin(
  timeoutMs: number = STDIN_TIMEOUT_MS,
  stream: NodeJS.ReadStream = process.stdin,
): Promise<string> {
  return new Promise((resolve) => {
    if (stream.isTTY) {
      resolve("");
      return;
    }
    let data = "";
    const timer = setTimeout(() => resolve(data), timeoutMs);
    const done = (): void => {
      clearTimeout(timer);
      resolve(data);
    };
    stream.setEncoding("utf8");
    stream.on("data", (chunk: string) => {
      data += chunk;
    });
    stream.on("end", done);
    stream.on("error", done);
  });
}
