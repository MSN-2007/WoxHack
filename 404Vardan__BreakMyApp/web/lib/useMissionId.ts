"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { latestMissionId } from "./api";

/** The mission id from the URL; "latest" is swapped for the newest mission's id. */
export function useMissionId(suffix = ""): { id: string | null; none: boolean; error: string | null } {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [none, setNone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const raw = params.id;
  useEffect(() => {
    if (raw !== "latest") return;
    latestMissionId()
      .then((id) => (id ? router.replace(`/app/missions/${id}${suffix}`) : setNone(true)))
      .catch((e) => setError(String(e.message ?? e)));
  }, [raw, router, suffix]);
  return { id: raw === "latest" ? null : raw, none, error };
}
