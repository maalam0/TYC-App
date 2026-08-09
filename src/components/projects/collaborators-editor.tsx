"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { setProjectCollaborators } from "@/lib/actions/projects";
import type { Profile } from "@/lib/types/domain";
import { Button } from "@/components/ui/button";

export function CollaboratorsEditor({
  projectId,
  users,
  selectedIds,
}: {
  projectId: string;
  users: Profile[];
  selectedIds: string[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState(new Set(selectedIds));
  const [saving, setSaving] = useState(false);

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function save() {
    setSaving(true);
    await setProjectCollaborators(projectId, [...selected]);
    setSaving(false);
    router.refresh();
  }

  if (users.length === 0) {
    return <p className="text-sm text-slate-500">Não há utilizadores externos registados.</p>;
  }

  return (
    <div className="space-y-2">
      <ul className="space-y-1">
        {users.map((u) => (
          <li key={u.id} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={selected.has(u.id)} onChange={() => toggle(u.id)} id={`collab-${u.id}`} />
            <label htmlFor={`collab-${u.id}`}>
              {u.name} <span className="text-slate-400">({u.email})</span>
            </label>
          </li>
        ))}
      </ul>
      <Button type="button" variant="secondary" disabled={saving} onClick={save}>
        {saving ? "A guardar..." : "Guardar colaboradores"}
      </Button>
    </div>
  );
}
