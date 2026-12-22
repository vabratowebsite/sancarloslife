"use client";

import { useRef, useState } from "react";

type Cursor = { stage: "library" | "pages"; after: number };
type Slice = { next: Cursor | null; copied: number; skipped: number; failed: string[]; position: number; total: number; waitSeconds?: number; error?: string };
const START: Cursor = { stage: "library", after: 0 };

export function CopyPhotosButton() {
  const [state, setState] = useState<"idle" | "running" | "done">("idle");
  const [note, setNote] = useState("");
  const [progress, setProgress] = useState({ position: 0, total: 0, copied: 0 });
  const [failed, setFailed] = useState<string[]>([]);
  const stop = useRef(false);
  const cursor = useRef<Cursor>(START);

  async function run() {
    stop.current = false;
    setState("running");
    setNote("");
    if (cursor.current === START) {
      setFailed([]);
      setProgress({ position: 0, total: 0, copied: 0 });
    }
    let misses = 0;
    let waits = 0; // pauses in a row without getting any further
    while (!stop.current) {
      let slice: Slice;
      try {
        const res = await fetch("/api/media/copy-photos", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...cursor.current, giveUp: waits >= 3 }) });
        slice = (await res.json()) as Slice;
        if (!res.ok) {
          setNote(slice.error || "Something went wrong. Try again.");
          break;
        }
        misses = 0;
      } catch {
        if (++misses >= 5) {
          setNote("The connection dropped. Press Continue to carry on where it stopped.");
          break;
        }
        await new Promise((r) => setTimeout(r, 5000));
        continue;
      }
      setProgress((p) => ({ position: slice.position, total: slice.total, copied: p.copied + slice.copied }));
      if (slice.failed.length) setFailed((f) => [...new Set([...f, ...slice.failed])]);
      if (!slice.next) {
        cursor.current = START;
        setState("done");
        return;
      }
      waits = slice.waitSeconds && slice.next.stage === cursor.current.stage && slice.next.after === cursor.current.after ? waits + 1 : 0;
      cursor.current = slice.next;
      if (slice.waitSeconds) {
        setNote("The old site asked for a short pause. Carrying on in 30 seconds.");
        await new Promise((r) => setTimeout(r, slice.waitSeconds! * 1000));
        setNote("");
      }
    }
    setState("idle");
  }

  const percent = progress.total ? Math.floor((progress.position / progress.total) * 100) : 0;
  return (
    <div style={{ marginTop: 6 }}>
      <p style={{ margin: "0 0 12px" }}>Copies every photo into your own storage. Keep this tab open while it runs. You can stop and continue; nothing is copied twice.</p>
      <button type="button" className="btn btn--style-primary btn--size-medium" style={{ margin: 0 }} onClick={() => (state === "running" ? (stop.current = true) : void run())}>
        {state === "running" ? "Stop" : progress.position && state === "idle" ? "Continue" : state === "done" ? "Check again" : "Copy photos"}
      </button>
      {progress.total > 0 && (
        <div style={{ marginTop: 12 }}>
          <progress value={progress.position} max={progress.total} style={{ width: "100%" }} aria-label="Photos checked" />
          <p role="status" style={{ margin: "4px 0 0" }}>
            {state === "done" ? "Finished. " : `${percent}%. `}
            {progress.position.toLocaleString("en-US")} of {progress.total.toLocaleString("en-US")} checked, {progress.copied.toLocaleString("en-US")} files copied, {failed.length} not found.
          </p>
        </div>
      )}
      {note && <p role="alert" style={{ margin: "8px 0 0" }}>{note}</p>}
      {failed.length > 0 && (
        <details style={{ marginTop: 8 }}>
          <summary>{failed.length} photos weren&rsquo;t found on the old site</summary>
          <ul>
            {failed.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
