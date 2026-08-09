"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { disconnectGoogleCalendar } from "@/lib/actions/users";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function GoogleCalendarPanel({ connected }: { connected: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <Card className="p-4">
      <h2 className="mb-1 text-sm font-semibold text-slate-900">Google Calendar</h2>
      <p className="mb-3 text-sm text-slate-500">
        {connected
          ? "A conta Google Calendar da empresa está ligada. As reservas confirmadas são sincronizadas automaticamente."
          : "Ainda não está ligada nenhuma conta Google Calendar. Sem ligação, a app continua a funcionar normalmente — apenas não cria eventos no Google Calendar."}
      </p>
      {connected ? (
        <Button
          variant="secondary"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              await disconnectGoogleCalendar();
              router.refresh();
            })
          }
        >
          Desligar
        </Button>
      ) : (
        <a href="/api/google/connect">
          <Button type="button">Ligar Google Calendar</Button>
        </a>
      )}
    </Card>
  );
}
