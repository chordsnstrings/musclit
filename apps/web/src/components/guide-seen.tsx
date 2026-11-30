"use client";
import { useEffect } from "react";

/** Opening the walkthrough counts as having seen how to film: we stop asking before uploads. */
export function GuideSeen() {
  useEffect(() => { void fetch("/api/guide", { method: "POST" }).catch(() => {}); }, []);
  return null;
}
