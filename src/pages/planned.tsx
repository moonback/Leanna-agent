import { Check, Clock } from "lucide-react";

import type { NavItem } from "@/app/navigation";
import { Badge } from "@/components/ui/badge";

/** Honest placeholder for modules scheduled in a later phase: no fake data, no dead buttons. */
export function PlannedPage({ item }: { item: NavItem }) {
  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold tracking-tight">{item.label}</h2>
          <p className="text-sm text-muted-foreground">{item.description}</p>
        </div>
        <Badge variant="secondary" className="gap-1">
          <Clock className="size-3" aria-hidden /> Disponible en Phase {item.phase}
        </Badge>
      </div>
      <div className="rounded-xl border bg-card p-5">
        <p className="mb-3 text-sm font-medium">Fonctionnalités prévues</p>
        <ul className="space-y-2">
          {item.planned?.map((line) => (
            <li key={line} className="flex items-start gap-2 text-sm text-muted-foreground">
              <Check className="mt-0.5 size-4 shrink-0 text-primary/70" aria-hidden />
              {line}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-muted-foreground">
          Ce module n'est pas encore implémenté. Aucune donnée n'est simulée.
        </p>
      </div>
    </div>
  );
}
