"use client";

import dynamic from "next/dynamic";
import LandingShell from "./Shell";

const XrayScene = dynamic(() => import("./XrayScene"), { ssr: false });

export default function XrayLanding() {
  return <LandingShell concept="xray" scene={<XrayScene />} />;
}
