import { Suspense } from "react";
import { Loading } from "@/components/ui";
import FullMap from "./FullMap";

export default function MapPage() {
  return (
    <Suspense fallback={<Loading label="Opening map" />}>
      <FullMap />
    </Suspense>
  );
}
