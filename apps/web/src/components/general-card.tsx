import { Screen } from "./ui";
import { Uploader } from "./uploader";

/** "Something else": no exact card or walkthrough, so this page is the guide: the three general angles. */
export function GeneralCard({ firstTime }: { firstTime: boolean }) {
  return (
    <Screen back="/app/new" eyebrow="New Reel" title="Something else"
      action={<Uploader exerciseId={null} markGuideSeen={firstTime} />}>
      <p className="text-[1.02rem] leading-relaxed">We don't have an exact guide for this one yet, so the muscles may be less accurate. Use the angle that fits best:</p>
      <div className="stagger mt-6 space-y-3">
        {[["angle-side", "Side-on", "Most lifts: squats, deadlifts, swings, presses on a bench"], ["angle-behind", "From behind", "Pull-ups and pulldowns"], ["angle-front", "From the front", "Curls and standing presses"]].map(([f, t, d]) => (
          <figure key={f} className="overflow-hidden rounded-[16px] border border-line bg-card">
            <img src={`/guide/${f}.png`} alt={t} className="w-full img-in" />
            <figcaption className="border-t border-line px-4 py-3"><span className="font-medium">{t}</span><span className="block text-sm text-muted">{d}</span></figcaption>
          </figure>
        ))}
      </div>
    </Screen>
  );
}
