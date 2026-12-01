import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** Ancienne adresse d'un bulletin : tout passe par Progression (le sondage de 2 minutes d'abord, puis le bulletin). */
export default async function ParentBulletinPage({ searchParams }: { searchParams: Promise<{ bulletin?: string }> }) {
  const { bulletin } = await searchParams;
  redirect(`/compte/progression${bulletin === "mi-saison" || bulletin === "fin-saison" ? `?bulletin=${bulletin}` : ""}`);
}
