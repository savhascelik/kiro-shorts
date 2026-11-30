/**
 * Input_Bar (Requirements 3.8, 9.1–9.3, 9.8, 10.1, 12.1): the public GitHub
 * repository URL field with Fetch and Cancel, the local file picker, and
 * Load Demo.
 *
 * The form submit handler covers both a Fetch click and Enter in the URL
 * field (Requirement 9.2). `noValidate` turns off the browser's own URL
 * validation so every value reaches `parsePublicRepoUrl` through `onFetch`
 * and invalid input gets the inline message (Requirement 9.3). This
 * component issues no network requests itself.
 */
import { useState, type ChangeEvent, type FormEvent } from "react";

/** File extensions the file picker accepts (Requirement 10.1). */
export const FILE_ACCEPT = ".txt,.log,.patch,.diff,.json";

const URL_INPUT_ID = "repo-url";
const URL_ERROR_ID = "repo-url-error";

export interface InputBarProps {
  /** `true` while a fetch or file load is in progress (Requirement 9.8). */
  loading: boolean;
  /** Inline message text for the current URL error, if any (Requirement 9.3). */
  urlError?: string;
  /** Called with the trimmed URL field value on submit (Requirement 9.2). */
  onFetch(url: string): void;
  /** Aborts the current load (Requirement 9.9). */
  onCancel(): void;
  /** Called once per selected file (Requirement 10.2). */
  onLoadFile(file: File): void;
  /** Sets the Demo_Feed as the Current_Feed (Requirement 3.8). */
  onLoadDemo(): void;
  /** Sets this repository's Self_Feed as the Current_Feed; the button is hidden when absent. */
  onLoadSelf?: () => void;
}

export function InputBar({
  loading,
  urlError,
  onFetch,
  onCancel,
  onLoadFile,
  onLoadDemo,
  onLoadSelf,
}: InputBarProps) {
  const [url, setUrl] = useState("");
  const hasError = urlError !== undefined && urlError !== "";

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (loading) {
      return;
    }
    onFetch(url.trim());
  }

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
    <form className="input-bar" onSubmit={handleSubmit} noValidate>
      <label htmlFor={URL_INPUT_ID}>Public GitHub repository URL</label>
      <input
        id={URL_INPUT_ID}
        className="input"
        type="url"
        name="repo-url"
        inputMode="url"
        autoComplete="off"
        spellCheck={false}
        placeholder="https://github.com/owner/repo"
        value={url}
        onChange={(event) => setUrl(event.currentTarget.value)}
        aria-invalid={hasError ? true : undefined}
        aria-describedby={hasError ? URL_ERROR_ID : undefined}
      />
      <button type="submit" className="button button--primary" disabled={loading}>
        Fetch
      </button>
      <button type="button" className="button" disabled={!loading} onClick={onCancel}>
        Cancel
      </button>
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
      {hasError ? (
        <p id={URL_ERROR_ID} className="input-error">
          {urlError}
        </p>
      ) : null}
    </form>
  );
}
