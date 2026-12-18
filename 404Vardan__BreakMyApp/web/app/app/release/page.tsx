import { redirect } from "next/navigation";

// Ship check now lives inside each test.
export default function ReleasePage() {
  redirect("/app/missions/latest/ship");
}
