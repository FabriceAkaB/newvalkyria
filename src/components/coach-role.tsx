"use client";

import { createContext, useContext } from "react";

/** Qui est connecté à l'Espace Technique : éducateur, ou consultant (lecture seule). Donné par la mise en page du
 *  portail, pour que le menu soit le bon dès le premier affichage. */
const Ctx = createContext(false);

export function CoachRoleProvider({ consultant, children }: { consultant: boolean; children: React.ReactNode }) {
  return <Ctx.Provider value={consultant}>{children}</Ctx.Provider>;
}

export const useIsConsultant = () => useContext(Ctx);
