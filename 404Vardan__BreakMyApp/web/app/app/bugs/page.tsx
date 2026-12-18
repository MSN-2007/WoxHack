import BugList from "@/components/BugList";
import { Masthead } from "@/components/ui";

export default function BugsPage() {
  return (
    <>
      <Masthead code="Bugs" title="Bugs"
        sub="Every bug here broke twice in a row, each time in a fresh browser. Open one for the steps, a screenshot and the fix." />
      <BugList />
    </>
  );
}
