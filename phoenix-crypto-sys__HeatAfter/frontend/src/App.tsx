import React, { Suspense, lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { LoadingPanel } from "./components/shared/StatusPrimitives";
import { HeatAfterProvider } from "./hooks/useHeatAfterContext";

const OverviewPage = lazy(() =>
  import("./pages/OverviewPage").then((m) => ({ default: m.OverviewPage }))
);
const HeatMapPage = lazy(() =>
  import("./pages/HeatMapPage").then((m) => ({ default: m.HeatMapPage }))
);
const SimulationsPage = lazy(() =>
  import("./pages/SimulationsPage").then((m) => ({ default: m.SimulationsPage }))
);
const CascadePage = lazy(() =>
  import("./pages/CascadePage").then((m) => ({ default: m.CascadePage }))
);
const RiskAnalysisPage = lazy(() =>
  import("./pages/RiskAnalysisPage").then((m) => ({ default: m.RiskAnalysisPage }))
);
const UncertaintyPage = lazy(() =>
  import("./pages/UncertaintyPage").then((m) => ({ default: m.UncertaintyPage }))
);
const RecommendationsPage = lazy(() =>
  import("./pages/RecommendationsPage").then((m) => ({ default: m.RecommendationsPage }))
);
const AboutPage = lazy(() =>
  import("./pages/AboutPage").then((m) => ({ default: m.AboutPage }))
);

export const App: React.FC = () => {
  return (
    <HeatAfterProvider>
      <BrowserRouter>
        <Suspense
          fallback={
            <div className="p-8">
              <LoadingPanel label="Loading view…" />
            </div>
          }
        >
          <Routes>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/map" element={<HeatMapPage />} />
            <Route path="/simulate" element={<SimulationsPage />} />
            <Route path="/cascade" element={<CascadePage />} />
            <Route path="/risk" element={<RiskAnalysisPage />} />
            <Route path="/uncertainty" element={<UncertaintyPage />} />
            <Route path="/recommendations" element={<RecommendationsPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </HeatAfterProvider>
  );
};

export default App;
