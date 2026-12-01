/**
 * Input_Bar (Requirements 3.8, 10.1, 12.1): the local file picker, This Repo,
 * and Load Demo. This component issues no network requests.
 */
import type { ChangeEvent } from "react";

/** File extensions the file picker accepts (Requirement 10.1). */
export const FILE_ACCEPT = ".txt,.log,.patch,.diff,.json";

export interface InputBarProps {
  /** `true` while a file load is in progress. */
  loading: boolean;
  /** Called once per selected file (Requirement 10.2). */
  onLoadFile(file: File): void;
  /** Sets the Demo_Feed as the Current_Feed (Requirement 3.8). */
  onLoadDemo(): void;
  /** Sets this repository's Self_Feed as the Current_Feed; the button is hidden when absent. */
  onLoadSelf?: () => void;
}

export function InputBar({ loading, onLoadFile, onLoadDemo, onLoadSelf }: InputBarProps) {
  function handleFileChange(event: ChangeEvent<HTMLInputElement>): void {
    const input = event.currentTarget;
    const file = input.files?.[0];
    // Reset so selecting the same file again fires another change event.
    input.value = "";
    if (file !== undefined) {
      onLoadFile(file);
    }
  }

  return (
    <form className="input-bar" aria-busy={loading ? true : undefined}>
      <label className="button file-picker">
        <span>Load git log or storyboard file</span>
        <input type="file" accept={FILE_ACCEPT} onChange={handleFileChange} />
      </label>
      {onLoadSelf === undefined ? null : (
        <button type="button" className="button" onClick={onLoadSelf}>
          This Repo
        </button>
      )}
      <button type="button" className="button" onClick={onLoadDemo}>
        Load Demo
      </button>
    </form>
  );
}
