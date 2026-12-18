"use client";

import dynamic from "next/dynamic";
import LandingShell from "./Shell";

const CityScene = dynamic(() => import("./CityScene"), { ssr: false });

export default function CityLanding() {
  return <LandingShell concept="city" scene={<CityScene />} />;
}
