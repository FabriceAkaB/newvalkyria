"use client";

import { useEffect } from "react";

import { rememberPartner } from "@/lib/partner-link";

/** Garde le code de l'académie sur l'appareil : la famille peut revenir s'inscrire plus tard. */
export function PartnerRemember({ code }: { code: string }) {
  useEffect(() => rememberPartner(code), [code]);
  return null;
}
