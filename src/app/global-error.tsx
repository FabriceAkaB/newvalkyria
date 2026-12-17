"use client";

import { AppError } from "@/components/app-error";

/** Erreur dans la mise en page racine elle-même : même écran, dans sa propre page. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  return (
    <html lang="fr">
      <body style={{ margin: 0 }}>
        <AppError error={error} />
      </body>
    </html>
  );
}
