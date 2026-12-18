import { Suspense } from "react";
import Sidebar from "@/components/Sidebar";
import SearchPalette from "@/components/SearchPalette";
import RecordedBanner from "@/components/RecordedBanner";

export default function DashboardLayout({ children }: LayoutProps<"/app">) {
  return (
    <div className="flex min-h-screen">
      <Suspense fallback={<div className="w-[228px] shrink-0 border-r border-line" />}>
        <Sidebar />
        <SearchPalette />
      </Suspense>
      <main className="lab-grid min-w-0 flex-1 px-8 py-7">
        <RecordedBanner />
        {children}
      </main>
    </div>
  );
}
