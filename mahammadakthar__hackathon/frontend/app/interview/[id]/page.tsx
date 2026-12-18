"use client";

import React from "react";
import { useParams } from "next/navigation";
import { LiveKitInterviewView } from "@/components/LiveKitInterviewView";

export default function InterviewSessionPage() {
  const params = useParams<{ id: string }>();
  return <LiveKitInterviewView initialSessionId={params.id} />;
}
