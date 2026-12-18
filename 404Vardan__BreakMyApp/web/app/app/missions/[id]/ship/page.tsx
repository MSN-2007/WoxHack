"use client";

import { Suspense } from "react";
import ShipCheck from "@/components/ShipCheck";
import { Empty, ErrorBox, Loading } from "@/components/ui";
import { useMissionId } from "@/lib/useMissionId";

function Ship() {
  const { id, none, error } = useMissionId("/ship");
  if (error) return <ErrorBox message={error} />;
  if (none) return <Empty title="No tests yet" />;
  return id ? <ShipCheck missionId={id} /> : <Loading />;
}

export default function ShipPage() {
  return <Suspense fallback={<Loading />}><Ship /></Suspense>;
}
