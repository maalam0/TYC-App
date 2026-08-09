import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth/session";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { SignOutButton } from "@/components/layout/sign-out-button";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");

  const roleLabel = { admin: "Admin", equipa: "Equipa interna", externo: "Colaborador externo" }[
    profile.role
  ];

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="border-b border-slate-200 bg-white p-4 md:w-56 md:shrink-0 md:border-b-0 md:border-r">
        <div className="mb-6 px-2">
          <p className="text-sm font-semibold text-slate-900">Correção de Cor</p>
          <p className="text-xs text-slate-500">Calendarização</p>
        </div>
        <SidebarNav role={profile.role} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-slate-900">{profile.name}</p>
            <p className="text-xs text-slate-500">{roleLabel}</p>
          </div>
          <SignOutButton />
        </header>
        <main className="flex-1 overflow-x-auto p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
