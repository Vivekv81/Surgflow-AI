import { redirect } from "next/navigation";

export const instant = false;

export default async function AnalysisIndex({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/analyses/${id}/timeline`);
}
