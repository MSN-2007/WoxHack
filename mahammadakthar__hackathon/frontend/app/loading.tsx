import React from "react";

export default function Loading() {
  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6 animate-fade-in-up">
      <div className="space-y-2.5">
        <div className="h-5 w-36 rounded-full bg-white/[0.06] animate-pulse" />
        <div className="h-8 w-64 rounded-xl bg-white/[0.08] animate-pulse" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 ob-card rounded-2xl h-80 animate-pulse" />
        <div className="lg:col-span-5 ob-card rounded-2xl h-80 animate-pulse" />
      </div>
    </section>
  );
}
