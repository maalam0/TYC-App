"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { CalendarDays, FolderKanban, AlertTriangle, Users, ListChecks } from "lucide-react";
import type { Role } from "@/lib/types/domain";

const LINKS: { href: string; label: string; icon: typeof CalendarDays; roles: Role[] }[] = [
  { href: "/calendario", label: "Calendário", icon: CalendarDays, roles: ["admin", "equipa", "externo"] },
  { href: "/projetos", label: "Projetos", icon: FolderKanban, roles: ["admin", "equipa", "externo"] },
  { href: "/conflitos", label: "Conflitos", icon: AlertTriangle, roles: ["admin", "equipa"] },
  { href: "/admin/utilizadores", label: "Utilizadores", icon: Users, roles: ["admin"] },
  { href: "/admin/campos", label: "Campos", icon: ListChecks, roles: ["admin"] },
];

export function SidebarNav({ role }: { role: Role }) {
  const pathname = usePathname();
  const links = LINKS.filter((l) => l.roles.includes(role));

  return (
    <nav className="flex flex-col gap-1">
      {links.map(({ href, label, icon: Icon }) => {
        const active = pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={clsx(
              "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              active ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
            )}
          >
            <Icon size={16} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
