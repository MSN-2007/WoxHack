import CityLanding from "@/components/landing/CityLanding";

export const metadata = {
  title: "BreakMyApp: AI built your app. Our AI breaks it before your users do.",
};

// Home page: the 3D city landing. The X-ray version lives at /landing/xray.
export default function Home() {
  return <CityLanding />;
}
