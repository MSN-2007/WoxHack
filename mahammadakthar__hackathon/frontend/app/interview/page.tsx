"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { LiveKitInterviewView } from "@/components/LiveKitInterviewView";

function InterviewSearchWrapper() {
  const params = useSearchParams();
  const sessionId = params.get("session") || undefined;
  return <LiveKitInterviewView initialSessionId={sessionId} />;
}

export default function InterviewPage() {
  return (
    <Suspense
      fallback={
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
          <div className="ob-card rounded-2xl h-72 animate-pulse" />
        </section>
      }
    >
      <InterviewSearchWrapper />
    </Suspense>
  );
}
