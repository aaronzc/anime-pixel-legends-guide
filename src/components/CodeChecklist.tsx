"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "anime-pixel-legends-code-checklist-v1";

export type ChecklistRow = {
  code: string;
  gems: number;
  ore: number;
  crestRolls: number;
};

export type ChecklistLabels = {
  legend: string;
  summary: string;
  remaining: string;
  reset: string;
  saved: string;
  redeemed: string;
  gems: string;
  ore: string;
  crestRolls: string;
};

function formatCount(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

export function CodeChecklist({
  rows,
  labels,
}: {
  rows: ChecklistRow[];
  labels: ChecklistLabels;
}) {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === "object") {
          setChecked(parsed as Record<string, boolean>);
        }
      }
    } catch {
      // Private browsing or a blocked storage API: the checklist still works
      // for this page view without persisting.
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(checked));
    } catch {
      // Ignore storage failures; state remains in memory.
    }
  }, [checked, hydrated]);

  const done = rows.filter((row) => checked[row.code]).length;
  const remaining = rows.filter((row) => !checked[row.code]);
  const remainingGems = remaining.reduce((sum, row) => sum + row.gems, 0);
  const remainingOre = remaining.reduce((sum, row) => sum + row.ore, 0);
  const remainingCrests = remaining.reduce((sum, row) => sum + row.crestRolls, 0);

  return (
    <div className="code-checklist" data-tool="code-checklist">
      <p className="code-checklist__summary" role="status" aria-live="polite">
        {labels.summary
          .replace("{done}", String(done))
          .replace("{total}", String(rows.length))}
      </p>

      <fieldset className="code-checklist__fieldset">
        <legend className="code-checklist__legend">{labels.legend}</legend>
        <ul className="code-checklist__list">
          {rows.map((row) => {
            const isChecked = Boolean(checked[row.code]);
            return (
              <li key={row.code} className="code-checklist__item" data-done={isChecked}>
                <label className="code-checklist__label">
                  <input
                    type="checkbox"
                    className="code-checklist__checkbox"
                    checked={isChecked}
                    onChange={(event) =>
                      setChecked((current) => ({
                        ...current,
                        [row.code]: event.target.checked,
                      }))
                    }
                    aria-label={`${labels.redeemed}: ${row.code}`}
                  />
                  <code className="code-checklist__code">{row.code}</code>
                </label>
                <span className="code-checklist__rewards">
                  {formatCount(row.gems)} {labels.gems} · {formatCount(row.ore)}{" "}
                  {labels.ore} · {formatCount(row.crestRolls)} {labels.crestRolls}
                </span>
              </li>
            );
          })}
        </ul>
      </fieldset>

      <div className="code-checklist__footer">
        <div>
          <span className="code-checklist__remaining-label">{labels.remaining}</span>
          <span className="code-checklist__remaining-value">
            {formatCount(remainingGems)} {labels.gems} · {formatCount(remainingOre)}{" "}
            {labels.ore} · {formatCount(remainingCrests)} {labels.crestRolls}
          </span>
        </div>
        <button
          type="button"
          className="code-checklist__reset"
          onClick={() => setChecked({})}
          disabled={done === 0}
        >
          {labels.reset}
        </button>
      </div>
      <p className="code-checklist__saved">{labels.saved}</p>
    </div>
  );
}
