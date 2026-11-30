import { Screen } from "./ui";
import { Uploader } from "./uploader";

/** "Something else": no exact card or walkthrough, so this page is the guide: the three general angles. */
export function GeneralCard({ firstTime }: { firstTime: boolean }) {
  return (
    <Screen back="/app/new" eyebrow="New Reel" title="Something else"
      action={<Uploader exerciseId={null} markGuideSeen={firstTime} />}>
      <p className="text-[1.05rem]">We don't have an exact guide for this one yet, so the muscles may be less accurate. Use the angle that fits best:</p>
      <div className="mt-4 space-y-3">
        <img src="/guide/angle-side.png" alt="Side-on for most lifts" className="w-full rounded-3xl" />
        <img src="/guide/angle-behind.png" alt="From behind for pull-ups and pulldowns" className="w-full rounded-3xl" />
        <img src="/guide/angle-front.png" alt="From the front for curls and presses" className="w-full rounded-3xl" />
      </div>
    </Screen>
  );
}
