import { redirect } from "next/navigation";

// Upload now lives on the exercise screen itself (no extra step). Old links land there.
export default async function UploadPage({ params }: { params: Promise<{ exercise: string }> }) {
  redirect(`/app/new/${(await params).exercise}`);
}
