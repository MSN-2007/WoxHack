"use client";

import { Suspense } from "react";
import BugList from "@/components/BugList";
import { Empty, ErrorBox, Loading } from "@/components/ui";
import { useMissionId } from "@/lib/useMissionId";

function Bugs() {
  const { id, none, error } = useMissionId("/bugs");
  if (error) return <ErrorBox message={error} />;
  if (none) return <Empty title="No tests yet" />;
  return id ? <BugList missionId={id} /> : <Loading />;
}

export default function TestBugsPage() {
  return <Suspense fallback={<Loading />}><Bugs /></Suspense>;
}
