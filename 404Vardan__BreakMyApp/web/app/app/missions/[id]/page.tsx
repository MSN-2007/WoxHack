import { Suspense } from "react";
import { Loading } from "@/components/ui";
import MissionControl from "./MissionControl";

export default function MissionPage() {
  return (
    <Suspense fallback={<Loading label="Opening mission" />}>
      <MissionControl />
    </Suspense>
  );
}
