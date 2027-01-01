import "@/components/jp-suivi.css";

import type { ReactNode } from "react";

/** Le cadre des écrans du suivi de JP (serveur). */
export const SuiviPage = ({ children, wide }: { children: ReactNode; wide?: boolean }) => (
  <div className="admin-content">
    <div className={`admin-section mda sv${wide ? " sv-wide" : ""}`}>{children}</div>
  </div>
);
export const NoPlan = () => <p className="sv-note">Le plan n&apos;est pas encore rangé dans le site.</p>;
export const frDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", timeZone: "UTC" }).replace(/^1 /, "1er ");
