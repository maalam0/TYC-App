import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth/session";
import { listUsers, isGoogleCalendarConnected } from "@/lib/actions/users";
import { UserManagement } from "@/components/admin/user-management";
import { GoogleCalendarPanel } from "@/components/admin/google-calendar-panel";

export default async function UtilizadoresPage() {
  const profile = await getCurrentProfile();
  if (!profile || profile.role !== "admin") redirect("/calendario");

  const [users, connected] = await Promise.all([listUsers(), isGoogleCalendarConnected()]);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-lg font-semibold text-slate-900">Utilizadores e integrações</h1>
      <GoogleCalendarPanel connected={connected} />
      <UserManagement users={users} currentUserId={profile.id} />
    </div>
  );
}
