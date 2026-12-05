"use client";

import { useEffect, useState } from "react";

/**
 * Filters server-rendered rows of `#tableId` by free text (row text) and an
 * optional `data-filter` value. Without JavaScript every row stays visible.
 */
export function TableFilter({
  tableId,
  textLabel,
  selectLabel,
  allLabel,
  emptyLabel,
  options,
}: {
  tableId: string;
  textLabel: string;
  selectLabel: string;
  allLabel: string;
  emptyLabel: string;
  options: string[];
}) {
  const [text, setText] = useState("");
  const [choice, setChoice] = useState("");
  const [shown, setShown] = useState(-1);

  useEffect(() => {
    const rows = document.querySelectorAll<HTMLTableRowElement>(
      `#${tableId} tbody tr`,
    );
    const needle = text.trim().toLowerCase();
    let count = 0;
    rows.forEach((row) => {
      const match =
        (!needle || (row.textContent ?? "").toLowerCase().includes(needle)) &&
        (!choice || row.dataset.filter === choice);
      row.hidden = !match;
      if (match) count += 1;
    });
    setShown(count);
  }, [tableId, text, choice]);

  return (
    <div className="table-filter mt-4">
      <label>
        <span>{textLabel}</span>
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="table-filter__input"
        />
      </label>
      <label>
        <span>{selectLabel}</span>
        <select
          value={choice}
          onChange={(e) => setChoice(e.target.value)}
          className="table-filter__input"
        >
          <option value="">{allLabel}</option>
          {options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>
      {shown === 0 ? (
        <p className="text-sm text-ink-muted" role="status">
          {emptyLabel}
        </p>
      ) : null}
    </div>
  );
}
