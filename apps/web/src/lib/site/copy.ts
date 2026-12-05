// Conversion copy shared by the marketing pages. Plain words, no claims we can't stand behind (CLAUDE.md).

export const STEPS = [
  { t: "Film", d: "Use your phone's own camera app. Pick the exercise first and we show you the exact angle." },
  { t: "Check", d: "Upload the clip. A free check looks at framing, light, shake and the number of people, and tells you if it'll work." },
  { t: "Choose", d: "See the plan: the muscles, the pause points, the style. Change anything, add your logo, turn on the 3D spin." },
  { t: "Post", d: "About two minutes later, download the 1080×1920 MP4 and copy the caption and hashtags." },
];

export const INCLUDED = [
  ["Muscles that move with the body", "Soft red overlays follow the working muscles rep after rep, with corner brackets on the one in focus."],
  ["A pause at the key point of each rep", "The Reel freezes where the muscle works hardest, so viewers actually see it."],
  ["Cards with a coaching cue", "Each muscle gets its name, its role and one line of coaching, in plain English."],
  ["A summary at the end", "Every muscle worked, primary movers first. The frame people screenshot."],
  ["A caption and hashtags", "Written for the exercise and ready to paste into Instagram."],
  ["Your logo, never ours", "No watermark, ever. Add your own logo in the corner you choose, or leave it off."],
] as const;

export const PROMISES = [
  ["Free check first", "Every clip is checked before you pay. If it won't work, you see why and you're not charged."],
  ["Pay after you've seen the plan", "You review the muscles, pauses and style first. Pay $2 only when you're happy."],
  ["Failed Reel, Reel back", "If something goes wrong while your Reel is made, the Reel goes straight back to your account."],
  ["Reels never expire", "Unused Reels stay yours, even if you cancel the monthly plan."],
] as const;

// The 3D spin (D79): optional, same price, about a minute longer, offered only when the whole body is in shot.
export const SPIN = {
  intro: "Turn it on for a Reel where your whole body is in shot. At one pause, the Reel becomes a 3D body in your pose, circles it once with the working muscles lit up, then lands back on your video.",
  points: [
    ["Your choice, every Reel", "It's off until you switch it on, and it costs the same as any Reel."],
    ["Head to feet in shot", "The 3D body is posed from your video, so it's offered only when your whole body is visible at a pause."],
    ["About a minute longer", "A Reel with the 3D spin takes about three minutes to make instead of two. We email you when it's ready."],
  ],
} as const;

export const FAQ_CORE = [
  { q: "What do I need to film?", a: "Your phone and something to stand it on. Pick the exercise in Musclit first and it shows you the exact angle, height and distance. Film with your phone's normal camera app, then upload." },
  { q: "Which exercises work?", a: "Any exercise. Fourteen have their own filming guide and tuned settings: deadlift, Romanian deadlift, squat, lunge, kettlebell swing, kettlebell snatch, clean and jerk, overhead press, bench press, push-up, pull-up, lat pulldown, barbell row and biceps curl. For anything else, choose “Something else”: Musclit names the exercise and the muscles, and you can change them before you pay. One exercise and one person per clip, up to 60 seconds." },
  { q: "What if my video doesn't work?", a: "The free check catches it before you pay: framing, light, shake, more than one person, or a body the tracker can't follow. You get the reason in plain words and you're never charged for a clip that fails." },
  { q: "When do I pay?", a: "After the free check and after you've reviewed the plan, just before the Reel is made. One Reel costs $2, or use a Reel from a pack or the monthly plan." },
  { q: "Is there a watermark?", a: "Never. You can add your own logo (PNG or SVG) in the corner you choose, and turn it on or off for each video." },
  { q: "Do you change my footage?", a: "No. We never add filters or change colour, brightness or blur, even during pauses. Styles only add layers on top, so a dark or shaky clip stays dark or shaky. That's why the free check comes first." },
  { q: "What is the 3D spin?", a: "An option you can turn on for each Reel. At one pause, the Reel turns into a 3D body in your pose, circles it once with the working muscles lit up, and lands back on your video. It costs the same as any Reel. It's offered when your whole body, head to feet, is in shot at a pause, and the Reel takes about a minute longer to make. Your own video isn't changed." },
  { q: "Do Reels expire?", a: "No. Reels you've bought never expire, and they stay in your account even if you cancel the monthly plan." },
  { q: "Is it an app I download?", a: "It's a web app that installs from your browser: open it on your phone and add it to your home screen. No app store needed. It works on iPhone and Android." },
  { q: "Can I cancel the monthly plan?", a: "Any time, from Settings. Cancelling stops future monthly Reels; the ones you already have stay." },
  { q: "Who owns the Reel?", a: "You do. Post it on Instagram, TikTok, YouTube Shorts or anywhere else." },
];

export type Persona = {
  slug: string; name: string; label: string; title: string; lead: string; metaTitle: string; metaDescription: string;
  pains: [string, string][]; uses: [string, string][]; faq: { q: string; a: string }[];
};

export const PERSONAS: Persona[] = [
  {
    slug: "personal-trainers", name: "Personal trainers", label: "For personal trainers",
    title: "Show clients what each lift is working. Without an evening in an editor.",
    lead: "Film a client's set, upload it between sessions, and post a Reel that teaches. The muscles light up, the Reel pauses at the key point of each rep, and the caption is written for you.",
    metaTitle: "Muscle-map Reels for personal trainers",
    metaDescription: "Turn a client's set into an Instagram Reel with the working muscles lit up, pauses at each rep and a ready caption. $2 a Reel, free check first.",
    pains: [
      ["Editing eats your evenings", "Masking a muscle frame by frame, adding freeze frames and text takes 30 to 60 minutes a clip."],
      ["Plain gym clips get scrolled past", "A set with nothing to look at doesn't show what you know."],
      ["You're on the gym floor, not at a desk", "Musclit works from your phone, start to finish."],
    ],
    uses: [
      ["Technique tips", "Show where a deadlift should be felt, with the cue on screen."],
      ["Client spotlights", "Turn a client's PR into a Reel that explains the lift (with their OK)."],
      ["Programme previews", "Post the key lifts of a new block, one Reel each."],
    ],
    faq: [
      { q: "Can I use clips of my clients?", a: "Yes, as long as your client agrees to be filmed and posted. One person per clip works best, so the tracker follows the right body." },
      { q: "How long does it take per Reel?", a: "About two minutes to make once you've chosen your options, or about three with the 3D spin. The upload and free check come first and take a few minutes more." },
      { q: "Can I add my logo?", a: "Yes. Upload your logo once (PNG or SVG), choose a corner, and switch it on or off for each Reel." },
    ],
  },
  {
    slug: "gym-owners", name: "Gym owners", label: "For gym owners",
    title: "Post coaching your members can learn from, every week.",
    lead: "Your coaches already film sets. Musclit turns them into branded Reels with the working muscles shown, so your feed teaches and your logo is on every one.",
    metaTitle: "Muscle-map Reels for gyms and studios",
    metaDescription: "Branded Instagram Reels for your gym: the working muscles lit up, pauses at each rep, your logo in the corner. $1.50 a Reel with the 90-Reel pack.",
    pains: [
      ["A content plan nobody has time for", "Paying an editor for every clip adds up fast; doing it in-house means nights in an editing app."],
      ["A feed that all looks the same", "Workout clips without teaching don't give people a reason to follow or visit."],
      ["Brand consistency", "16 styles and your logo keep every Reel looking like yours."],
    ],
    uses: [
      ["Exercise of the week", "One lift, one Reel, the muscles explained."],
      ["Class and equipment intros", "Show new members what each machine or class works."],
      ["Coach features", "Each coach films their favourite lift; you post it with your logo."],
    ],
    faq: [
      { q: "Do you offer team accounts?", a: "Not yet. Musclit is one account per person, so a gym can use one login for its content. The 90-Reel pack ($135) brings each Reel down to $1.50." },
      { q: "Is there a watermark?", a: "Never. Your logo can go in any corner, and you can turn it off per Reel." },
      { q: "Do Reels expire?", a: "No. A 90-Reel pack lasts as long as you need it to." },
    ],
  },
  {
    slug: "fitness-creators", name: "Fitness creators", label: "For fitness creators",
    title: "Reels that teach, so people save them.",
    lead: "Muscle overlays, pauses at the hardest point of each rep and clear cards turn a set into something people come back to. You get a caption and hashtags to start from.",
    metaTitle: "Muscle-overlay Reels for fitness creators",
    metaDescription: "Make muscle-overlay Reels from your phone in about two minutes: tracked red muscles, rep pauses, cue cards, caption and hashtags. No watermark.",
    pains: [
      ["The look takes hours by hand", "Rotoscoping muscles and timing freeze frames in an editor is slow, fiddly work."],
      ["Posting rhythm suffers", "When one Reel takes an evening, you post less."],
      ["Templates look like templates", "16 styles, all built for 1080×1920, keep it clean and readable."],
    ],
    uses: [
      ["Exercise explainers", "What a lift works, shown on your own body."],
      ["Form checks", "Pause at the key point, show the cue, compare reps."],
      ["Series", "One muscle group a week, every lift in the same style."],
    ],
    faq: [
      { q: "Can I post to TikTok and YouTube Shorts too?", a: "Yes. You get a standard 1080×1920 MP4 that you can post anywhere." },
      { q: "Is the original audio kept?", a: "Yes, if you want it: the original sound is kept, smoothed over the pauses. You can also turn the sound off." },
      { q: "Can I change the muscles it picks?", a: "Yes. Before you pay you can rename the exercise, switch muscles on or off and move the pause points." },
    ],
  },
];
