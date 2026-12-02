import type { Metadata } from "next";
import { DirectIdeaView } from "@/components/DirectDetailViews";

export const dynamic = "force-dynamic";

const PUBLIC_IDEA_STATUSES = new Set([
  "published",
  "voting",
  "planned",
  "in_progress",
  "completed",
]);

const DEFAULT_IMAGE = "/images/hero-dream-city.jpg";
const DEFAULT_TITLE = "Инициатива · Якутск Решает";
const DEFAULT_DESC = "Официальный портал городских инициатив и голосований для 15 округов Якутска";

interface PublicIdeaMeta {
  id: number;
  title: string;
  description: string;
  district_label: string;
  status: string;
  photos?: Array<{ url: string }>;
}

async function fetchPublicIdeaForMeta(id: number): Promise<PublicIdeaMeta | null> {
  const base = (process.env.BACKEND_INTERNAL_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
  try {
    const res = await fetch(`${base}/api/ideas/${id}`, { cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json()) as PublicIdeaMeta;
    if (!data || !PUBLIC_IDEA_STATUSES.has(data.status)) return null;
    return data;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const parsedId = Number.parseInt(id, 10);
  if (!Number.isInteger(parsedId) || parsedId <= 0) {
    return {
      title: DEFAULT_TITLE,
      description: DEFAULT_DESC,
      openGraph: { title: DEFAULT_TITLE, description: DEFAULT_DESC, images: [{ url: DEFAULT_IMAGE }] },
    };
  }

  const idea = await fetchPublicIdeaForMeta(parsedId);
  if (!idea) {
    return {
      title: DEFAULT_TITLE,
      description: DEFAULT_DESC,
      openGraph: { title: DEFAULT_TITLE, description: DEFAULT_DESC, images: [{ url: DEFAULT_IMAGE }] },
    };
  }

  const title = `${idea.title} — Якутск Решает`;
  const snippet = (idea.description || "").replace(/\s+/g, " ").trim().slice(0, 160);
  const description = idea.district_label ? `${idea.district_label} · ${snippet}` : snippet;
  const image = idea.photos?.[0]?.url || DEFAULT_IMAGE;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "article",
      images: [{ url: image }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}

export default async function DirectIdeaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const parsedId = Number.parseInt(id, 10);
  const ideaId = Number.isInteger(parsedId) && parsedId > 0 ? parsedId : null;
  return <DirectIdeaView ideaId={ideaId} />;
}
