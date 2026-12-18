import { Suspense } from "react";
import TestTabs from "@/components/TestTabs";

export default function TestLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense fallback={<div className="-mx-4 -mt-3 mb-3 h-[52px] border-b border-line" />}>
        <TestTabs />
      </Suspense>
      {children}
    </>
  );
}
