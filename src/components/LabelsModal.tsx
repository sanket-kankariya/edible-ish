import React, { useState } from "react";
import { Merge, Plus, Trash2, X } from "lucide-react";
import type { Label, LabelGroup } from "@shared/types";
import { api } from "../api";

export const LabelsModal: React.FC<{
  labels: Label[];
  groups: LabelGroup[];
  onClose: () => void;
  onRefresh: () => Promise<void>;
}> = ({ labels, groups, onClose, onRefresh }) => {
  const [newLabel, setNewLabel] = useState("");
  const [newGroup, setNewGroup] = useState("");
  const [mergeSource, setMergeSource] = useState("");
  const [mergeTarget, setMergeTarget] = useState("");

  const handleCreateLabel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim()) return;
    await api.createLabel(newLabel.trim());
    setNewLabel("");
    await onRefresh();
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroup.trim()) return;
    await api.createLabelGroup(newGroup.trim());
    setNewGroup("");
    await onRefresh();
  };

  const handleMerge = async () => {
    if (!mergeSource || !mergeTarget || mergeSource === mergeTarget) return;
    await api.mergeLabels(mergeSource, mergeTarget);
    setMergeSource("");
    setMergeTarget("");
    await onRefresh();
  };

  return (
    <div className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-xs flex items-center justify-center p-0 sm:p-4">
      <div className="bg-white dark:bg-stone-900 sm:border border-stone-200 dark:border-stone-800 rounded-none sm:rounded-2xl w-full h-full sm:h-auto max-w-2xl sm:max-h-[88vh] flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 dark:border-stone-800">
          <h2 className="text-lg font-bold">Manage Labels & Groups</h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 space-y-6">
          {/* Label Groups */}
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wide text-stone-500 mb-2">
              Label Groups
            </h3>
            <form onSubmit={handleCreateGroup} className="flex gap-2 mb-3">
              <input
                value={newGroup}
                onChange={(e) => setNewGroup(e.target.value)}
                placeholder="New group (e.g. Cuisine, Meal Type, Diet)"
                className="flex-1 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-1.5 text-sm"
              />
              <button className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-sm font-medium flex items-center gap-1 cursor-pointer">
                <Plus className="w-4 h-4" /> Add Group
              </button>
            </form>
            <div className="flex flex-wrap gap-2">
              {groups.map((g) => (
                <span
                  key={g.id}
                  className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-stone-100 dark:bg-stone-800 text-sm"
                >
                  {g.title}
                  <button
                    onClick={async () => {
                      await api.deleteLabelGroup(g.id);
                      await onRefresh();
                    }}
                    className="text-stone-400 hover:text-red-500 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))}
              {groups.length === 0 && (
                <p className="text-xs text-stone-500">No label groups yet.</p>
              )}
            </div>
          </div>

          {/* Labels */}
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wide text-stone-500 mb-2">
              Labels ({labels.length})
            </h3>
            <form onSubmit={handleCreateLabel} className="flex gap-2 mb-3">
              <input
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="New label..."
                className="flex-1 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-1.5 text-sm"
              />
              <button className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-sm font-medium flex items-center gap-1 cursor-pointer">
                <Plus className="w-4 h-4" /> Add Label
              </button>
            </form>

            <div className="divide-y divide-stone-200 dark:divide-stone-800 border border-stone-200 dark:border-stone-800 rounded-xl overflow-hidden">
              {labels.map((l) => (
                <div
                  key={l.id}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-sm bg-white dark:bg-stone-900"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-medium truncate">{l.title}</span>
                    <span className="text-xs text-stone-400">({l.recipeCount ?? 0})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={l.groupId ?? ""}
                      onChange={async (e) => {
                        await api.updateLabel(l.id, { groupId: e.target.value || null });
                        await onRefresh();
                      }}
                      className="text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-2 py-1"
                    >
                      <option value="">No Group</option>
                      {groups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.title}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={async () => {
                        await api.deleteLabel(l.id);
                        await onRefresh();
                      }}
                      className="p-1 text-stone-400 hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
              {labels.length === 0 && (
                <div className="p-4 text-xs text-stone-500 text-center">No labels created yet.</div>
              )}
            </div>
          </div>

          {/* Merge Labels */}
          {labels.length >= 2 && (
            <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-800">
              <h3 className="text-xs font-bold uppercase tracking-wide text-stone-500 mb-2 flex items-center gap-1">
                <Merge className="w-3.5 h-3.5" /> Merge Duplicate Labels
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={mergeSource}
                  onChange={(e) => setMergeSource(e.target.value)}
                  className="rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-2.5 py-1.5 text-xs"
                >
                  <option value="">Source (will be removed)</option>
                  {labels.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.title}
                    </option>
                  ))}
                </select>
                <span className="text-xs text-stone-500">into</span>
                <select
                  value={mergeTarget}
                  onChange={(e) => setMergeTarget(e.target.value)}
                  className="rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-2.5 py-1.5 text-xs"
                >
                  <option value="">Target (keep)</option>
                  {labels.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.title}
                    </option>
                  ))}
                </select>
                <button
                  onClick={handleMerge}
                  disabled={!mergeSource || !mergeTarget || mergeSource === mergeTarget}
                  className="px-3 py-1.5 rounded-xl bg-stone-800 dark:bg-stone-200 text-white dark:text-stone-900 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Merge
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
