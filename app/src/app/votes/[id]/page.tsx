import type { Metadata } from "next";
import { DirectVoteView } from "@/components/DirectDetailViews";

export const dynamic = "force-dynamic";

const DEFAULT_IMAGE = "/images/hero-dream-city.jpg";
const DEFAULT_TITLE = "Голосование · Якутск Решает";
const DEFAULT_DESC = "Официальный портал городских инициатив и голосований для 15 округов Якутска";

interface PublicSurveyMeta {
  id: number;
  question: string;
  description?: string | null;
  district_label?: string | null;
  before_photo_url?: string | null;
  after_photo_url?: string | null;
}

async function fetchPublicSurveyForMeta(id: number): Promise<PublicSurveyMeta | null> {
  const base = (process.env.BACKEND_INTERNAL_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
  try {
    const res = await fetch(`${base}/api/surveys/${id}`, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as PublicSurveyMeta;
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

  const survey = await fetchPublicSurveyForMeta(parsedId);
  if (!survey) {
    return {
      title: DEFAULT_TITLE,
      description: DEFAULT_DESC,
      openGraph: { title: DEFAULT_TITLE, description: DEFAULT_DESC, images: [{ url: DEFAULT_IMAGE }] },
    };
  }

  const title = `${survey.question} — Якутск Решает`;
  const snippet = (survey.description || survey.question || "").replace(/\s+/g, " ").trim().slice(0, 160);
  const description = survey.district_label ? `${survey.district_label} · ${snippet}` : snippet;
  const image = survey.after_photo_url || survey.before_photo_url || DEFAULT_IMAGE;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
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

export default async function DirectVotePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const parsedId = Number.parseInt(id, 10);
  const surveyId = Number.isInteger(parsedId) && parsedId > 0 ? parsedId : null;
  return <DirectVoteView surveyId={surveyId} />;
}
