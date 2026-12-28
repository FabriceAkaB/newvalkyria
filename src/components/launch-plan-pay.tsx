import { PlanMaitreSimulation } from "@/components/plan-maitre-simulation";
import { listScenarios, torontoToday } from "@/lib/launch-scenarios-repo";
import { planCharges } from "@/lib/plan-maitre-charges";
import { mergeLiveScenarios } from "@/lib/plan-maitre-ete-2027";
import { getLaunchView } from "@/lib/season-launch-repo";

/** La paie annuelle du Plan maître, avec les mêmes chiffres, sur les autres pages de JP. */
export async function LaunchPlanPay() {
  const [scenarios, launch] = await Promise.all([
    listScenarios(500, torontoToday()).catch((e) => (console.error("fiches", e), [])),
    getLaunchView("Été 2027", false).catch((e) => (console.error("lancement", e), null))
  ]);
  return <PlanMaitreSimulation payOnly programs={mergeLiveScenarios(scenarios).programs} {...planCharges(launch)} taxMode={launch?.data.taxes ?? "ajoutees"} ages={null} winterFirst={false} />;
}
