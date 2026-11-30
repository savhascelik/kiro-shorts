// The five spike answers sent by the host after "Run Spike Checks".
import type { CSSProperties } from "react";
import type { SpikeAnswer } from "../shared/messages";
const CELL_STYLE: CSSProperties = {
  borderTop: "1px solid var(--vscode-panel-border, #444)",
  padding: "4px 6px",
  textAlign: "left",
  verticalAlign: "top",
};
export function SpikeResultsTable({ answers }: { answers: readonly SpikeAnswer[] }) {
  return (
    <section>
      <h2 style={{ fontSize: 14, margin: "16px 0 4px" }}>Spike results</h2>
      <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 12 }}>
        <thead>
          <tr>
            <th style={CELL_STYLE}>#</th>
            <th style={CELL_STYLE}>Question</th>
            <th style={CELL_STYLE}>Answer</th>
            <th style={CELL_STYLE}>Detail</th>
          </tr>
        </thead>
        <tbody>
          {answers.map((answer) => (
            <tr key={answer.id}>
              <td style={CELL_STYLE}>{answer.id}</td>
              <td style={CELL_STYLE}>{answer.question}</td>
              <td style={CELL_STYLE}>{answer.answer}</td>
              <td style={CELL_STYLE}>
                {answer.detail}
                <div style={{ opacity: 0.75 }}>{answer.howChecked}</div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
