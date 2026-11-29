import { Compass } from "lucide-react";
import { isRouteErrorResponse, Link, useRouteError } from "react-router";

import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";

export function RouteErrorPage() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) {
    return (
      <div className="p-10">
        <EmptyState icon={Compass} title="Page introuvable">
          <Link to="/" className="text-sm text-primary hover:underline">
            Retour au dashboard
          </Link>
        </EmptyState>
      </div>
    );
  }
  return (
    <div className="p-10">
      <ErrorState title="Erreur inattendue de l'interface" error={error} />
    </div>
  );
}
