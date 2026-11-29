import Link from "next/link";

import { GroupTalkReport } from "@/components/group-talk-report";
import type { GroupTalk } from "@/lib/group-talk-repo";

/** L'historique des causeries, groupe par groupe (admin et portail) : on suit ce que chaque groupe a demandé et ce qui
 *  a été décidé, d'une causerie à l'autre. */
export function GroupTalkHistory({
  action,
  talks,
  groups,
  group,
  admin = false,
  activityHref
}: {
  action: string;
  talks: GroupTalk[];
  groups: { label: string; count: number; last: string | null }[];
  group: string | null;
  admin?: boolean;
  activityHref?: (activityId: string) => string;
}) {
  return (
    <div style={{ display: "grid", gap: 14 }}>
      {groups.length ? (
        <nav className="admin-tabs" style={{ margin: 0, padding: 0, flexWrap: "wrap" }} aria-label="Groupes">
          <Link href={action} className="admin-tab" data-active={String(!group)} style={{ textDecoration: "none" }}>
            Tous les groupes
          </Link>
          {groups.map((g) => (
            <Link key={g.label} href={`${action}?groupe=${encodeURIComponent(g.label)}`} className="admin-tab" data-active={String(group === g.label)} style={{ textDecoration: "none" }}>
              {g.label} ({g.count})
            </Link>
          ))}
        </nav>
      ) : null}
      {talks.length ? (
        <div style={{ display: "grid", gap: "0.75rem" }}>
          {talks.map((t) => (
            <GroupTalkReport key={t.id} talk={t} admin={admin} showGroup={!group} activityHref={activityHref?.(t.activityId)} />
          ))}
        </div>
      ) : (
        <div className="admin-stat-card">
          <p style={{ margin: 0, color: "var(--adm-text-2)" }}>
            Aucune causerie enregistrée{group ? " pour ce groupe" : ""}. Sur la borne de la pratique, onglet « Causerie » : un bouton pour commencer, un pour finir.
          </p>
        </div>
      )}
    </div>
  );
}
