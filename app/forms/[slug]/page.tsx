import { notFound } from "next/navigation";
import { GuideView } from "@/components/GuideView";
import { GUIDES, findGuide } from "@/lib/guides";

export const dynamicParams = false;

export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }));
}

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const guide = findGuide(slug);
  if (!guide) notFound();
  return <GuideView guide={guide} />;
}
