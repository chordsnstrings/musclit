import { LinkButton, Screen } from "./ui";

/** "Something else": no exact card, so show the three general angles. */
export function GeneralCard() {
  return (
    <Screen back="/app/new" eyebrow="Step 1 of 2" title="Something else" action={<LinkButton href="/app/new/other/upload">Choose video</LinkButton>}>
      <p className="text-[1.05rem]">We don't have an exact guide for this one yet, so the muscles may be less accurate. Use the angle that fits best:</p>
      <div className="mt-4 space-y-3">
        <img src="/guide/angle-side.png" alt="Side-on for most lifts" className="w-full rounded-3xl" />
        <img src="/guide/angle-behind.png" alt="From behind for pull-ups and pulldowns" className="w-full rounded-3xl" />
        <img src="/guide/angle-front.png" alt="From the front for curls and presses" className="w-full rounded-3xl" />
      </div>
    </Screen>
  );
}
