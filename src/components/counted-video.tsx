"use client";

import { useRef } from "react";

/** Une vidéo de progression : la première lecture est comptée. Un compteur raté ne gêne jamais la famille. */
export function CountedVideo({ id, src }: { id: string; src?: string }) {
  const sent = useRef(false);
  const count = () => {
    if (sent.current) return;
    sent.current = true;
    void fetch(`/api/compte/progression-video/${id}`, { method: "POST", keepalive: true }).catch(() => null);
  };
  return <video src={src} controls playsInline preload="metadata" onPlay={count} style={{ width: "100%", borderRadius: 10, background: "#000", aspectRatio: "16 / 9" }} />;
}
