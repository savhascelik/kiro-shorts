/**
 * Reads a user-selected local file in the browser (Requirements 10.2, 10.3, 10.4).
 *
 * The file is read with `File.text()`, which decodes UTF-8 locally; zero
 * bytes go over the network. The size check runs before any read, so a file
 * larger than Max_File_Size is never read.
 */

/** Max_File_Size: 5 MiB (5,242,880 bytes). */
export const MAX_FILE_SIZE = 5_242_880;

/** Result of `readLocalFile`. */
export type ReadLocalFileResult =
  | { ok: true; text: string }
  | { ok: false; error: "file-too-large" | "file-read-failed" };

/** True when the name ends with `.json`, compared case-insensitively (D4). */
export function isStoryboardFileName(name: string): boolean {
  return name.toLowerCase().endsWith(".json");
}

/**
 * Reads the file as UTF-8 text. Files over MAX_FILE_SIZE return
 * `file-too-large` without calling `text()`; a rejected read returns
 * `file-read-failed`.
 */
export async function readLocalFile(
  file: Pick<File, "size" | "text">,
): Promise<ReadLocalFileResult> {
  if (file.size > MAX_FILE_SIZE) {
    return { ok: false, error: "file-too-large" };
  }
  try {
    return { ok: true, text: await file.text() };
  } catch {
    return { ok: false, error: "file-read-failed" };
  }
}
