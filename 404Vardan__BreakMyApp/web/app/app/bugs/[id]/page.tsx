import { Suspense } from "react";
import { Loading } from "@/components/ui";
import BugDetail from "./BugDetail";

export default function BugPage() {
  return (
    <Suspense fallback={<Loading label="Opening bug" />}>
      <BugDetail />
    </Suspense>
  );
}
