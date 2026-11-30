import { levelsOf, MAP_MUSCLES } from "@/components/site/body-map";
import { BodyMapTool } from "@/components/site/body-map-tool";
import { Block, CtaBand, JsonLd, PageHead } from "@/components/site/parts";
import { exercises, muscle } from "@/lib/content";
import { ld, pageMeta } from "@/lib/site/seo";

export const metadata = pageMeta({
  title: "Free body-map maker for workout posts",
  description: "Tap the muscles a workout trains, or start from a lift, and save a clean body-map image for an Instagram post or story. Free, no sign-up.",
  path: "/tools/body-map",
});

export default function BodyMapPage() {
  const presets = exercises().map((e) => ({ id: e.id, name: e.name, levels: levelsOf(e.muscles) }));
  const names = Object.fromEntries(MAP_MUSCLES.map((m) => [m, muscle(m).short]));
  return (
    <>
      <JsonLd data={[
        { "@context": "https://schema.org", "@type": "WebApplication", name: "Musclit body-map maker", applicationCategory: "DesignApplication", operatingSystem: "Any", offers: { "@type": "Offer", price: "0", priceCurrency: "USD" } },
        ld.crumbs([["Home", "/"], ["Free body-map maker", "/tools/body-map"]]),
      ]} />
      <PageHead label="Free tool · no sign-up" title="Make a body map for your next post."
        lead="Pick a lift or tap the muscles yourself, then save an image sized for a post or a story. Free to use for any workout." />
      <section className="pb-16"><div className="mx-auto w-full max-w-6xl px-5 md:px-8"><BodyMapTool presets={presets} names={names} /></div></section>
      <Block label="Want it moving?" title="Put the map on your own video." intro="Musclit tracks the working muscles on your clip rep by rep, pauses at the key point of each rep and adds cards like these. $2 a Reel, free check first." />
      <CtaBand from="tool-body-map" title="Same muscles, on your own set." />
    </>
  );
}
