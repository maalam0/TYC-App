"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2, UserPlus } from "lucide-react";
import { createUser, deleteUser, updateUserRole } from "@/lib/actions/users";
import { ROLES, type Profile, type Role } from "@/lib/types/domain";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { Card } from "@/components/ui/card";

const ROLE_LABELS: Record<Role, string> = {
  admin: "Admin",
  equipa: "Equipa interna",
  externo: "Colaborador externo",
};

export function UserManagement({ users, currentUserId }: { users: Profile[]; currentUserId: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("externo");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const result = await createUser({ name, email, password, role });
    if (!result.ok) {
      setError(result.error ?? "Erro ao criar utilizador.");
      return;
    }
    setName("");
    setEmail("");
    setPassword("");
    setRole("externo");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <Card className="p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Utilizadores</h2>
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="text-xs text-slate-500">
              <th className="py-1 font-medium">Nome</th>
              <th className="py-1 font-medium">Email</th>
              <th className="py-1 font-medium">Role</th>
              <th className="py-1 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-t border-slate-100">
                <td className="py-1.5">{u.name}</td>
                <td className="py-1.5 text-slate-500">{u.email}</td>
                <td className="py-1.5">
                  <Select
                    value={u.role}
                    disabled={u.id === currentUserId || pending}
                    onChange={(e) =>
                      startTransition(async () => {
                        await updateUserRole(u.id, e.target.value as Role);
                        router.refresh();
                      })
                    }
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                  </Select>
                </td>
                <td className="py-1.5 text-right">
                  {u.id !== currentUserId && (
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={pending}
                      onClick={() =>
                        startTransition(async () => {
                          await deleteUser(u.id);
                          router.refresh();
                        })
                      }
                    >
                      <Trash2 size={14} />
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card className="p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Novo utilizador</h2>
        <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome">
            <Input required value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Email">
            <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Password inicial">
            <Input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Field label="Role">
            <Select value={role} onChange={(e) => setRole(e.target.value as Role)}>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </Select>
          </Field>
          {error && <p className="text-sm text-rose-600 sm:col-span-2">{error}</p>}
          <div className="sm:col-span-2">
            <Button type="submit">
              <UserPlus size={14} /> Criar utilizador
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
