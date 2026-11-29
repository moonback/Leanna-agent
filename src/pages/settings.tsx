import type { ReactNode } from "react";
import { Link } from "react-router";

import { ErrorState } from "@/components/error-state";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useOpenRouterStatus } from "@/hooks/use-openrouter";
import { useSystemStatus } from "@/hooks/use-system-status";
import { formatBytes } from "@/lib/format";

function Section({ title, phase, children }: { title: string; phase?: number; children: ReactNode }) {
  return (
    <Card className="gap-0 p-0">
      <div className="flex items-center justify-between border-b px-5 py-3">
        <h3 className="text-sm font-semibold">{title}</h3>
        {phase && <Badge variant="secondary">Phase {phase}</Badge>}
      </div>
      <dl className="divide-y">{children}</dl>
    </Card>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[200px_1fr] items-center gap-4 px-5 py-3 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-all" data-selectable>
        {children}
      </dd>
    </div>
  );
}

export function SettingsPage() {
  const status = useSystemStatus();
  const ai = useOpenRouterStatus();
  const s = status.data;
  const v = (node: ReactNode) => (status.isPending ? <Skeleton className="h-4 w-40" /> : node);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight">Paramètres</h2>
        <p className="text-sm text-muted-foreground">
          Les sections marquées d'une phase deviennent modifiables lorsque le module correspondant est livré.
        </p>
      </div>

      {status.isError && <ErrorState error={status.error} onRetry={() => void status.refetch()} />}

      <Section title="Général">
        <Row label="Langue">Français</Row>
        <Row label="Thème">Sombre (par défaut)</Row>
      </Section>

      <Section title="IA">
        <Row label="Fournisseur">OpenRouter (https://openrouter.ai/api/v1)</Row>
        <Row label="Clé API">
          {ai.isPending ? (
            <Skeleton className="h-4 w-40" />
          ) : ai.data?.configured ? (
            "Configurée · Windows Credential Manager"
          ) : (
            "Non configurée"
          )}
        </Row>
        <Row label="Modèle par défaut">
          {ai.data?.defaultModel ? <span className="font-mono text-xs">{ai.data.defaultModel}</span> : "Aucun"}
        </Row>
        <Row label="Configuration">
          <Link to="/models" className="text-primary hover:underline">
            Gérer la clé, tester la connexion et choisir le modèle →
          </Link>
        </Row>
      </Section>

      <Section title="Stockage">
        <Row label="Base de données">{v(<span className="font-mono text-xs">{s?.databasePath}</span>)}</Row>
        <Row label="Taille">{v(s && formatBytes(s.databaseSizeBytes))}</Row>
        <Row label="Version du schéma">{v(s?.schemaVersion ?? "aucune migration")}</Row>
      </Section>

      <Section title="Sécurité" phase={5}>
        <Row label="Permissions par défaut">Tout refusé (lecture, écriture, réseau désactivés)</Row>
        <Row label="Approbations">Manuelles par défaut</Row>
      </Section>

      <Section title="À propos">
        <Row label="Version">{v(s?.appVersion)}</Row>
        <Row label="Plateforme">{v(s && `${s.os} / ${s.arch}`)}</Row>
        <Row label="Stack">Tauri 2 · Rust · SQLite (SQLx) · React · TypeScript</Row>
        <Row label="Documentation">docs/ dans le dépôt du projet</Row>
        <Row label="Licences">Dépendances sous licences MIT / Apache-2.0 (voir package.json et Cargo.toml)</Row>
      </Section>
    </div>
  );
}
