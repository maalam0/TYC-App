import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth/session";
import { listUsers } from "@/lib/actions/users";
import { UserManagement } from "@/components/admin/user-management";

export default async function UtilizadoresPage() {
  const profile = await getCurrentProfile();
  if (!profile || profile.role !== "admin") redirect("/calendario");

  const users = await listUsers();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-lg font-semibold text-slate-900">Utilizadores</h1>
      <UserManagement users={users} currentUserId={profile.id} />
    </div>
  );
}
