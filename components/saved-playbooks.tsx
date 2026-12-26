"use client";

import { useSyncExternalStore } from "react";
import { displayDay, gradePath, targetLabel } from "@/lib/playbook-codec";
import {
  getSavedPlaybooks,
  getServerSavedPlaybooks,
  removePlaybook,
  subscribeSavedPlaybooks,
  type SavedPlaybook,
} from "@/lib/playbook-store";

export function useSavedPlaybooks(): SavedPlaybook[] {
  return useSyncExternalStore(subscribeSavedPlaybooks, getSavedPlaybooks, getServerSavedPlaybooks);
}

export function SavedPlaybooks({
  onEdit,
  activeId,
}: {
  onEdit?: (item: SavedPlaybook) => void;
  activeId?: string | null;
}) {
  const saved = useSavedPlaybooks();
  if (saved.length === 0) {
    return (
      <p className="text-sm leading-6 text-[#93a394]">
        Nothing saved yet. Playbooks save to this browser as you make them.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-[#243028] rounded-xl border border-[#243028]">
      {saved.map((item) => (
        <li key={item.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-[#f4f7ef]">
              {item.plan.name}
              {item.id === activeId ? <span className="ml-2 font-mono text-[11px] text-[#d6ff4a]">EDITING</span> : null}
            </p>
            <p className="font-mono text-[12px] text-[#93a394]">
              Mint {item.plan.count}, flip {item.plan.flip}, hold {item.plan.hold}, target {targetLabel(item.plan.target)} ·{" "}
              {displayDay(item.plan.made)}
            </p>
          </div>
          <div className="flex gap-2">
            {onEdit ? (
              <button
                type="button"
                onClick={() => onEdit(item)}
                className="h-8 rounded-lg border border-[#243028] px-3 text-xs text-[#f4f7ef]"
              >
                Edit
              </button>
            ) : null}
            {/* A full page load, so the grade page always reads the new #p= hash. */}
            <a
              href={gradePath(item.plan)}
              className="inline-flex h-8 items-center rounded-lg bg-[#d6ff4a] px-3 text-xs font-semibold text-[#07140a]"
            >
              Grade
            </a>
            <button
              type="button"
              onClick={() => removePlaybook(item.id)}
              className="h-8 rounded-lg px-2 text-xs text-[#93a394] hover:text-[#ffd0d8]"
              aria-label={`Remove ${item.plan.name}`}
            >
              Remove
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}
