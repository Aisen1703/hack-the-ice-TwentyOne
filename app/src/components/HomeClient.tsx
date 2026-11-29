"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  EXTERNAL_PORTALS,
  INITIAL_GALLERY,
  INITIAL_IDEAS,
  INITIAL_NEWS,
  INITIAL_STATS,
} from "@/lib/seed-data";
import {
  addIdeaComment,
  getGalleryItems,
  getHomeSpheres,
  getIdeas,
  getNews,
  getPlatformStats,
  toggleGalleryLike,
  voteIdea,
} from "@/lib/api";
import {
  GalleryItem,
  IdeaItem,
  NewsItem,
  PlatformStats,
  VoteChoice,
} from "@/lib/types";
import { PageShell } from "@/components/PageShell";
import { IdeaVoteCard } from "@/components/IdeaVoteCard";
import { IdeaDetailDialog } from "@/components/IdeaDetailDialog";
import { ConfirmPhotoDialog } from "@/components/ConfirmPhotoDialog";
import { MoscowResultsMap } from "@/components/MoscowResultsMap";
import {
  ExternalPlatformIcon,
  HeartIcon,
  SliderArrowLeftIcon,
  SliderArrowRightIcon,
  StatIdeasIcon,
  StatParticipantsIcon,
  StatProjectsIcon,
  StatThemesIcon,
} from "@/components/icons/CrowdIcons";
import { SphereIllustration } from "@/components/icons/SphereArtwork";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MapPin, Play } from "lucide-react";

function formatStatNumber(val: number): string {
  return val.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

interface HeroSlide {
  id: string;
  image: string;
  badge?: string;
  title: string;
  subtitle?: string;
  address?: string;
  ctaLabel: string;
  ctaColor: string;
  ctaHref?: string;
  action?: "upload";
  variant: "bus" | "dream" | "confirm";
}

const HERO_SLIDES: HeroSlide[] = [
  {
    id: "slide-bus",
    image: "/images/hero-bus-stop.jpg",
    badge: "Транспорт",
    title: "Новый остановочный павильон",
    subtitle: "в Басманном районе",
    address: "ул. Верхняя Сыромятническая, д. 2",
    ctaLabel: "ХОЧУ ТАК ЖЕ",
    ctaColor: "#ff5834",
    ctaHref: "/propose/?sphere=transport",
    variant: "bus",
  },
  {
    id: "slide-dream",
    image: "/images/hero-dream-city.jpg",
    title: "ГОРОД ИДЕЙ — ГОРОД Мечты",
    subtitle: "Найди идеи — получи награду",
    ctaLabel: "ИГРАТЬ",
    ctaColor: "#1473e6",
    ctaHref: "/specialprojects/",
    variant: "dream",
  },
  {
    id: "slide-confirm",
    image: "/images/gallery-craft.jpg",
    title: "Подтверждайте реализацию идей",
    subtitle: "Загружайте фото и получайте до 1000 баллов",
    ctaLabel: "ЗАГРУЗИТЬ ФОТО",
    ctaColor: "#ff5834",
    action: "upload",
    variant: "confirm",
  },
  {
    id: "slide-dog",
    image: "/images/promo-dog.jpg",
    title: "Имя для кустарниковой собаки",
    subtitle: "Участвуйте в специальных проектах города",
    ctaLabel: "ПЕРЕЙТИ",
    ctaColor: "#1473e6",
    ctaHref: "/specialprojects/",
    variant: "dream",
  },
  {
    id: "slide-tram",
    image: "/images/promo-tram.jpg",
    title: "Новая сфера — Трамваи",
    subtitle: "Предлагайте идеи по развитию трамваев",
    ctaLabel: "ПРЕДЛОЖИТЬ",
    ctaColor: "#ff5834",
    ctaHref: "/propose/?sphere=tram",
    variant: "dream",
  },
];

export function HomeClient() {
  const [heroIndex, setHeroIndex] = useState(0);
  const [stats, setStats] = useState<PlatformStats>(INITIAL_STATS);
  const [ideas, setIdeas] = useState<IdeaItem[]>(INITIAL_IDEAS);
  const [mobileIdeaIdx, setMobileIdeaIdx] = useState(0);
  const [mobileNewsIdx, setMobileNewsIdx] = useState(0);
  const [gallery, setGallery] = useState<GalleryItem[]>(INITIAL_GALLERY);
  const [galleryOffset, setGalleryOffset] = useState(0);
  const [selectedIdea, setSelectedIdea] = useState<IdeaItem | null>(null);
  const [selectedNews, setSelectedNews] = useState<NewsItem | null>(null);
  const [selectedGallery, setSelectedGallery] = useState<GalleryItem | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const sphereScrollRef = useRef<HTMLDivElement>(null);

  const homeSpheres = getHomeSpheres();
  const newsList = getNews();
  const featuredNews = newsList[0] ?? INITIAL_NEWS[0];
  const sideNews = newsList.slice(1, 5);
  const votingIdeas = ideas.filter((i) => i.status === "voting").slice(0, 3);

  useEffect(() => {
    setStats(getPlatformStats());
    setIdeas(getIdeas());
    setGallery(getGalleryItems());
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 25000);
    return () => clearInterval(timer);
  }, []);

  function handleVote(id: string, choice: Exclude<VoteChoice, null>) {
    const next = voteIdea(id, choice);
    setIdeas(next);
    if (selectedIdea && selectedIdea.id === id) {
      setSelectedIdea(next.find((i) => i.id === id) ?? null);
    }
  }

  function handleAddComment(id: string, author: string, text: string) {
    const updated = addIdeaComment(id, author, text);
    setIdeas(getIdeas());
    if (updated) setSelectedIdea(updated);
  }

  function handleGalleryLike(id: string, e?: React.MouseEvent) {
    e?.stopPropagation();
    const next = toggleGalleryLike(id);
    setGallery(next);
    if (selectedGallery && selectedGallery.id === id) {
      setSelectedGallery(next.find((g) => g.id === id) ?? null);
    }
  }

  function handlePhotoSubmitted() {
    setGallery(getGalleryItems());
    setStats(getPlatformStats());
  }

  return (
    <PageShell>
      <div className="max-w-[1272px] mx-auto px-6 max-[550px]:px-5">
        {/* 1. HERO + PROMO BANNERS */}
        <section className="mt-8 max-[834px]:mt-5 max-[550px]:mt-4 mb-16 max-[834px]:mb-12 max-[550px]:mb-7">
          <div className="grid grid-cols-1 min-[551px]:grid-cols-[minmax(0,912fr)_minmax(0,288fr)] gap-6 max-[834px]:gap-4 items-stretch">
            {/* Main Carousel */}
            <div className="relative w-full max-w-[912px] max-[834px]:max-w-[472px] rounded-[24px] overflow-hidden bg-[#f2f4f7] aspect-[912/513] max-[550px]:aspect-[4/4.4] group">
              <div
                className="flex h-full transition-transform duration-500 ease-out"
                style={{ transform: `translateX(-${heroIndex * 100}%)` }}
              >
                {HERO_SLIDES.map((slide) => (
                  <div key={slide.id} className="relative w-full h-full shrink-0">
                    <img
                      src={slide.image}
                      alt={slide.title}
                      loading="eager"
                      className="w-full h-full object-cover"
                    />

                    {slide.variant === "bus" ? (
                      <div className="absolute inset-0 bg-gradient-to-r from-white/95 via-white/80 to-transparent flex flex-col justify-between p-8 max-[834px]:p-5 max-[550px]:p-4">
                        <div className="w-[390px] max-[834px]:w-[260px] max-w-full">
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#e37352] text-white text-[13px] max-[834px]:text-[11px] font-medium mb-4 max-[834px]:mb-2">
                            {slide.badge}
                          </span>
                          <div className="text-[36px] leading-[1.1] max-[1024px]:text-[26px] max-[834px]:text-[20px] font-bold text-[#282828]">
                            {slide.title}
                          </div>
                          <div className="text-[22px] max-[1024px]:text-[17px] max-[834px]:text-[14px] text-[#575756] mt-1.5 font-medium">
                            {slide.subtitle}
                          </div>
                          {slide.address && (
                            <div className="flex items-start gap-2 mt-4 max-[834px]:mt-2 text-[14px] max-[834px]:text-[12px] text-[#575756]">
                              <MapPin className="w-4 h-4 text-[#ff5834] shrink-0 mt-0.5" />
                              <span>{slide.address}</span>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-4">
                          <a
                            href={slide.ctaHref || "/propose/"}
                            style={{ backgroundColor: slide.ctaColor }}
                            className="inline-flex items-center justify-center px-8 py-3.5 max-[834px]:px-5 max-[834px]:py-2.5 rounded-[12px] text-white font-semibold text-[15px] max-[834px]:text-[12px] uppercase tracking-wide shadow-md hover:opacity-95 transition-opacity"
                          >
                            {slide.ctaLabel}
                          </a>
                          <div className="hidden min-[700px]:inline-flex items-center px-4 py-2 rounded-[16px] bg-[#ffb867] text-[#282828] font-extrabold text-[18px] -rotate-3 shadow-md">
                            Хотите так же?
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="absolute inset-0 bg-gradient-to-r from-[#eef7ff]/95 via-[#eef7ff]/75 to-transparent flex flex-col justify-between p-8 max-[834px]:p-5 max-[550px]:p-4">
                        <div className="w-[430px] max-w-full">
                          <div className="text-[34px] leading-[1.12] max-[1024px]:text-[24px] max-[834px]:text-[20px] font-extrabold text-[#1473e6]">
                            {slide.title}
                          </div>
                          <div className="text-[20px] max-[834px]:text-[14px] font-medium text-[#282828] mt-3 max-[834px]:mt-1.5">
                            {slide.subtitle}
                          </div>
                        </div>
                        <div>
                          {slide.action === "upload" ? (
                            <button
                              type="button"
                              onClick={() => setConfirmOpen(true)}
                              style={{ backgroundColor: slide.ctaColor }}
                              className="inline-flex items-center justify-center px-8 py-3.5 max-[834px]:px-5 max-[834px]:py-2.5 rounded-[12px] text-white font-semibold text-[15px] max-[834px]:text-[12px] uppercase tracking-wide shadow-md hover:opacity-95 cursor-pointer"
                            >
                              {slide.ctaLabel}
                            </button>
                          ) : (
                            <a
                              href={slide.ctaHref || "/specialprojects/"}
                              style={{ backgroundColor: slide.ctaColor }}
                              className="inline-flex items-center justify-center px-8 py-3.5 max-[834px]:px-5 max-[834px]:py-2.5 rounded-[12px] text-white font-semibold text-[15px] max-[834px]:text-[12px] uppercase tracking-wide shadow-md hover:opacity-95"
                            >
                              {slide.ctaLabel}
                            </a>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() =>
                  setHeroIndex((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)
                }
                aria-label="Предыдущий слайд"
                className="hidden min-[551px]:flex opacity-0 group-hover:opacity-100 transition-opacity absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 shadow-md items-center justify-center text-[#282828] hover:text-[#65aae0] cursor-pointer"
              >
                <SliderArrowLeftIcon className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setHeroIndex((prev) => (prev + 1) % HERO_SLIDES.length)}
                aria-label="Следующий слайд"
                className="hidden min-[551px]:flex opacity-0 group-hover:opacity-100 transition-opacity absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 shadow-md items-center justify-center text-[#282828] hover:text-[#65aae0] cursor-pointer"
              >
                <SliderArrowRightIcon className="w-5 h-5" />
              </button>

              <div className="absolute bottom-0 right-10 max-[550px]:right-4 flex items-end z-10">
                <svg
                  width="60"
                  height="30"
                  viewBox="0 0 60 30"
                  fill="none"
                  className="-mr-px shrink-0 max-[550px]:w-[36px] max-[550px]:h-[18px]"
                  aria-hidden="true"
                >
                  <path d="M60 30H0C30 30 30 0 60 0V30Z" fill="white" />
                </svg>
                <div className="bg-white h-[30px] max-[550px]:h-[18px] px-3 flex items-center gap-2">
                  {HERO_SLIDES.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setHeroIndex(idx)}
                      aria-label={`Слайд ${idx + 1}`}
                      className={`w-2.5 h-2.5 max-[550px]:w-2 max-[550px]:h-2 rounded-full transition-colors cursor-pointer ${
                        idx === heroIndex ? "bg-[#1473e6]" : "bg-[#dedede]"
                      }`}
                    />
                  ))}
                </div>
                <svg
                  width="60"
                  height="30"
                  viewBox="0 0 60 30"
                  fill="none"
                  className="-ml-px scale-x-[-1] shrink-0 max-[550px]:w-[36px] max-[550px]:h-[18px]"
                  aria-hidden="true"
                >
                  <path d="M60 30H0C30 30 30 0 60 0V30Z" fill="white" />
                </svg>
              </div>
            </div>

            {/* Right 3 Stacked Promo Banners */}
            <div className="hidden min-[551px]:flex flex-col justify-between gap-3">
              <a
                href="/specialprojects/"
                className="relative flex-1 rounded-[16px] overflow-hidden group min-h-[76px]"
              >
                <img
                  src="/images/promo-dog.jpg"
                  alt="Имя для кустарниковой собаки"
                  loading="eager"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-[#282828]/55 via-[#282828]/20 to-transparent p-3.5 flex flex-col justify-center">
                  <span className="text-white font-extrabold text-[18px] max-[1024px]:text-[13px] leading-tight drop-shadow">
                    Имя
                  </span>
                  <span className="text-white text-[12px] max-[1024px]:text-[10px] font-semibold drop-shadow">
                    для кустарниковой собаки
                  </span>
                </div>
              </a>

              <a
                href="/propose/?sphere=volunteer"
                className="relative flex-1 rounded-[16px] overflow-hidden group min-h-[76px]"
              >
                <img
                  src="/images/promo-volunteer.jpg"
                  alt="Вводим добро в моду! Предлагайте идеи!"
                  loading="eager"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-[#eef7ff]/90 via-[#eef7ff]/50 to-transparent p-3.5 flex flex-col justify-center">
                  <span className="text-[#1473e6] font-extrabold text-[15px] max-[1024px]:text-[12px] leading-tight">
                    Вводим
                  </span>
                  <span className="inline-block w-fit px-1.5 py-0.5 rounded bg-[#ff5f76] text-white font-bold text-[12px] max-[1024px]:text-[10px] my-0.5">
                    добро
                  </span>
                  <span className="text-[#1473e6] font-bold text-[12px] max-[1024px]:text-[10px] leading-tight">
                    в моду! Предлагайте идеи!
                  </span>
                </div>
              </a>

              <a
                href="/propose/?sphere=tram"
                className="relative flex-1 rounded-[16px] overflow-hidden group min-h-[76px]"
              >
                <img
                  src="/images/promo-tram.jpg"
                  alt="Новая сфера. По городу на трамвае!"
                  loading="eager"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-white/90 via-white/55 to-transparent p-3.5 flex flex-col justify-center">
                  <span className="inline-block w-fit px-2 py-0.5 rounded-full bg-[#b91c48] text-white text-[10px] font-semibold mb-1">
                    Новая сфера
                  </span>
                  <span className="text-[#282828] font-bold text-[14px] max-[1024px]:text-[11px] leading-tight">
                    По городу
                    <br />
                    на трамвае!
                  </span>
                </div>
              </a>
            </div>
          </div>
        </section>

        {/* 2. ABOUT PLATFORM + 4 STATS */}
        <section className="mb-16 max-[834px]:mb-12">
          <div className="flex flex-col min-[835px]:flex-row justify-between items-start min-[835px]:items-center gap-8">
            <div className="w-full min-[835px]:w-[360px]">
              <h2 className="min-[835px]:sr-only text-[26px] max-[834px]:text-[18px] max-[550px]:text-[24px] leading-8 font-semibold text-[#282828] mb-2">
                О платформе
              </h2>
              <p className="text-[16px] leading-6 text-[#282828] mb-3">
                Платформа Правительства Москвы «Город идей» дает возможность жителям
                предлагать идеи по развитию города.
              </p>
              <a
                href="/about/"
                className="inline-flex items-center justify-center px-6 py-2.5 rounded-[8px] bg-[#65aae0] hover:bg-[#3c8de2] text-white text-[14px] font-medium uppercase tracking-wide transition-colors"
              >
                ПОДРОБНЕЕ О НАС
              </a>
            </div>

            <div className="grid grid-cols-2 min-[551px]:grid-cols-4 gap-6 w-full min-[835px]:flex-1">
              <div className="flex flex-col items-center text-center">
                <StatParticipantsIcon className="w-8 h-8 text-[#282828] mb-2" />
                <div className="text-[40px] max-[1024px]:text-[28px] leading-[48px] font-bold text-[#65aae0] tabular-nums">
                  {formatStatNumber(stats.participants)}
                </div>
                <div className="text-[13px] text-[#8a8a8a] mt-1">Участника</div>
              </div>

              <a
                href="/propose/"
                className="flex flex-col items-center text-center group"
              >
                <StatThemesIcon className="w-8 h-8 text-[#282828] group-hover:text-[#65aae0] transition-colors mb-2" />
                <div className="text-[40px] max-[1024px]:text-[28px] leading-[48px] font-bold text-[#65aae0] tabular-nums">
                  {stats.themesCount}
                </div>
                <div className="text-[13px] text-[#8a8a8a] mt-1">
                  Темы для подачи идей
                </div>
              </a>

              <a
                href="/archive/"
                className="flex flex-col items-center text-center group"
              >
                <StatProjectsIcon className="w-8 h-8 text-[#282828] group-hover:text-[#65aae0] transition-colors mb-2" />
                <div className="text-[40px] max-[1024px]:text-[28px] leading-[48px] font-bold text-[#65aae0] tabular-nums">
                  {stats.completedProjects}
                </div>
                <div className="text-[13px] text-[#8a8a8a] mt-1">
                  Выполненных проекта
                </div>
              </a>

              <a
                href="/ideas/"
                className="flex flex-col items-center text-center group"
              >
                <StatIdeasIcon className="w-8 h-8 text-[#282828] group-hover:text-[#65aae0] transition-colors mb-2" />
                <div className="text-[40px] max-[1024px]:text-[28px] leading-[48px] font-bold text-[#65aae0] tabular-nums">
                  {formatStatNumber(stats.implementedIdeas)}
                </div>
                <div className="text-[13px] text-[#8a8a8a] mt-1">
                  Идеи реализованы
                </div>
              </a>
            </div>
          </div>
        </section>

        {/* 3. PROPOSE IDEAS BY SPHERE */}
        <div className="mb-16 max-[834px]:mb-12">
          <h2 className="text-[26px] max-[834px]:text-[18px] max-[550px]:text-[24px] leading-8 font-semibold text-[#282828] mb-6 max-[550px]:mb-5">
            Предлагайте идеи по развитию города
          </h2>

          {/* Desktop & Tablet grid */}
          <div className="hidden min-[551px]:grid grid-cols-3 min-[1025px]:grid-cols-4 gap-4">
            {homeSpheres.map((sphere) => (
              <a
                key={sphere.slug}
                href={`/propose/?sphere=${sphere.slug}`}
                className="sphere-pill-card group"
              >
                <div className="sphere-pill-fill-wrapper">
                  <div
                    className="sphere-pill-fill"
                    style={{ backgroundColor: sphere.color }}
                  />
                </div>
                <span className="relative z-10 text-white font-semibold text-[15px] max-[834px]:text-[13px] leading-tight flex-1 min-w-0 line-clamp-3">
                  {sphere.name}
                </span>
                <div className="relative z-10 w-[68px] h-[68px] max-[834px]:w-[52px] max-[834px]:h-[52px] shrink-0 flex items-center justify-center transition-transform group-hover:scale-105">
                  <SphereIllustration slug={sphere.slug} className="w-full h-full" />
                </div>
              </a>
            ))}

            <a
              href="/propose/?open=true"
              className="sphere-pill-card group"
              style={{ background: "#57bcfd" }}
            >
              <span className="relative z-10 text-white font-semibold text-[15px] max-[834px]:text-[13px] leading-tight flex-1 min-w-0">
                Предложить идею по другой сфере
              </span>
              <div className="relative z-10 w-[68px] h-[68px] max-[834px]:w-[52px] max-[834px]:h-[52px] shrink-0 flex items-center justify-center transition-transform group-hover:scale-105">
                <SphereIllustration slug="other" className="w-full h-full" />
              </div>
            </a>
          </div>

          {/* Mobile Horizontal Slider (<=550px) */}
          <div className="min-[551px]:hidden">
            <div
              ref={sphereScrollRef}
              className="flex gap-3 overflow-x-auto no-scrollbar pb-2"
            >
              {homeSpheres.map((sphere) => (
                <a
                  key={sphere.slug}
                  href={`/propose/?sphere=${sphere.slug}`}
                  className="sphere-mobile-card"
                  style={{ backgroundColor: sphere.color }}
                >
                  <span className="relative z-10 text-white font-semibold text-[13px] leading-tight line-clamp-3">
                    {sphere.name}
                  </span>
                  <div className="relative z-10 w-16 h-16 shrink-0">
                    <SphereIllustration slug={sphere.slug} className="w-full h-full" />
                  </div>
                </a>
              ))}
              <a
                href="/propose/?open=true"
                className="sphere-mobile-card"
                style={{ backgroundColor: "#57bcfd" }}
              >
                <span className="relative z-10 text-white font-semibold text-[12px] leading-tight">
                  Другая сфера
                </span>
                <div className="relative z-10 w-16 h-16 shrink-0">
                  <SphereIllustration slug="other" className="w-full h-full" />
                </div>
              </a>
            </div>
            <div className="flex items-center justify-center gap-6 mt-3">
              <button
                type="button"
                aria-label="Прокрутить сферы влево"
                onClick={() =>
                  sphereScrollRef.current?.scrollBy({ left: -240, behavior: "smooth" })
                }
                className="text-[#65aae0] p-1 cursor-pointer"
              >
                <SliderArrowLeftIcon className="w-5 h-5" />
              </button>
              <button
                type="button"
                aria-label="Прокрутить сферы вправо"
                onClick={() =>
                  sphereScrollRef.current?.scrollBy({ left: 240, behavior: "smooth" })
                }
                className="text-[#65aae0] p-1 cursor-pointer"
              >
                <SliderArrowRightIcon className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* 4. EVALUATE IDEAS SECTION */}
        <div className="mb-16 max-[834px]:mb-12">
          <h2 className="text-[26px] max-[834px]:text-[18px] max-[550px]:text-[24px] leading-8 font-semibold text-[#282828] mb-5">
            Оценивайте идеи, которые могут быть реализованы в городе
          </h2>

          <div className="hidden min-[551px]:flex flex-col">
            {votingIdeas.map((idea) => (
              <IdeaVoteCard
                key={idea.id}
                idea={idea}
                onVote={handleVote}
                onOpenDetail={setSelectedIdea}
              />
            ))}
          </div>

          <div className="min-[551px]:hidden">
            {votingIdeas[mobileIdeaIdx] && (
              <IdeaVoteCard
                idea={votingIdeas[mobileIdeaIdx]}
                onVote={handleVote}
                onOpenDetail={setSelectedIdea}
                compact
              />
            )}
            <div className="flex items-center justify-center gap-6 mt-3">
              <button
                type="button"
                aria-label="Предыдущая идея"
                onClick={() =>
                  setMobileIdeaIdx(
                    (prev) => (prev - 1 + votingIdeas.length) % votingIdeas.length
                  )
                }
                className="text-[#65aae0] p-1 cursor-pointer"
              >
                <SliderArrowLeftIcon className="w-5 h-5" />
              </button>
              <button
                type="button"
                aria-label="Следующая идея"
                onClick={() =>
                  setMobileIdeaIdx((prev) => (prev + 1) % votingIdeas.length)
                }
                className="text-[#65aae0] p-1 cursor-pointer"
              >
                <SliderArrowRightIcon className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex justify-end max-[550px]:justify-center mt-4">
            <a
              href="/votes/"
              className="text-[14px] text-[#65aae0] hover:text-[#1473e6] hover:underline font-medium"
            >
              Посмотреть все
            </a>
          </div>
        </div>

        {/* 5. NEWS SECTION */}
        <div className="mb-16 max-[834px]:mb-12">
          <h2 className="text-[26px] max-[834px]:text-[18px] max-[550px]:text-[24px] leading-8 font-semibold text-[#282828] mb-5">
            Новости
          </h2>

          <div className="hidden min-[1025px]:grid grid-cols-[minmax(0,599fr)_minmax(0,601fr)] gap-6">
            <div
              onClick={() => setSelectedNews(featuredNews)}
              className="rounded-[24px] bg-white shadow-[0_2px_10px_rgba(0,0,0,0.08)] overflow-hidden cursor-pointer group flex flex-col"
            >
              <div className="relative h-[334px] overflow-hidden">
                <img
                  src={featuredNews.image}
                  alt={featuredNews.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-white/95 via-white/75 to-transparent p-8 flex flex-col justify-center">
                  <div className="max-w-[260px]">
                    <div className="text-[28px] font-bold text-[#ff5834] leading-tight mb-2">
                      Хотите так же?
                    </div>
                    <div className="text-[18px] font-semibold text-[#282828] leading-snug">
                      Заходите в раздел «Предложить идею»
                    </div>
                  </div>
                </div>
              </div>
              <div className="p-6 flex-1 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedNews(featuredNews);
                    }}
                    className="px-3 py-1 rounded-[12px] border border-[#65aae0] text-[#65aae0] text-[12px] font-medium uppercase cursor-pointer"
                  >
                    {featuredNews.tag}
                  </button>
                  <span className="text-[12px] text-[#8a8a8a]">{featuredNews.date}</span>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedNews(featuredNews);
                  }}
                  className="text-left text-[18px] font-semibold text-[#282828] group-hover:text-[#65aae0] transition-colors cursor-pointer"
                >
                  {featuredNews.title}
                </button>
              </div>
            </div>

            <div className="flex flex-col justify-between gap-4">
              {sideNews.map((item) => (
                <div
                  key={item.id}
                  onClick={() => setSelectedNews(item)}
                  className="rounded-[16px] bg-white shadow-[0_2px_10px_rgba(0,0,0,0.08)] overflow-hidden flex items-stretch cursor-pointer group h-[106px]"
                >
                  <div className="w-[184px] shrink-0 overflow-hidden">
                    <img
                      src={item.image}
                      alt={item.title}
                      loading="eager"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <div className="p-3.5 flex-1 flex flex-col justify-between min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedNews(item);
                        }}
                        className="px-2.5 py-0.5 rounded-[12px] border border-[#65aae0] text-[#65aae0] text-[11px] font-medium uppercase truncate max-w-[185px] cursor-pointer"
                      >
                        {item.tag}
                      </button>
                      <span className="text-[12px] text-[#8a8a8a] shrink-0">
                        {item.date}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedNews(item);
                      }}
                      className="text-left text-[14px] leading-5 font-semibold text-[#282828] group-hover:text-[#65aae0] line-clamp-2 transition-colors cursor-pointer"
                    >
                      {item.title}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="hidden min-[551px]:flex min-[1025px]:hidden flex-col gap-5">
            <div
              onClick={() => setSelectedNews(featuredNews)}
              className="rounded-[24px] bg-white shadow-[0_2px_10px_rgba(0,0,0,0.08)] overflow-hidden cursor-pointer"
            >
              <div className="relative h-[260px] overflow-hidden">
                <img
                  src={featuredNews.image}
                  alt={featuredNews.title}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-white/95 via-white/75 to-transparent p-6 flex flex-col justify-center">
                  <div className="text-[24px] font-bold text-[#ff5834] mb-1">
                    Хотите так же?
                  </div>
                  <div className="text-[16px] font-semibold text-[#282828] max-w-[220px]">
                    Заходите в раздел «Предложить идею»
                  </div>
                </div>
              </div>
              <div className="p-5">
                <div className="flex items-center justify-between mb-2">
                  <span className="px-3 py-0.5 rounded-[12px] border border-[#65aae0] text-[#65aae0] text-[11px] font-medium uppercase">
                    {featuredNews.tag}
                  </span>
                  <span className="text-[12px] text-[#8a8a8a]">{featuredNews.date}</span>
                </div>
                <div className="text-[16px] font-semibold text-[#282828]">
                  {featuredNews.title}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              {sideNews.slice(0, 3).map((item) => (
                <div
                  key={item.id}
                  onClick={() => setSelectedNews(item)}
                  className="rounded-[16px] bg-white shadow-[0_2px_10px_rgba(0,0,0,0.08)] overflow-hidden cursor-pointer flex flex-col"
                >
                  <div className="h-[115px] overflow-hidden">
                    <img
                      src={item.image}
                      alt={item.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-3 flex-1 flex flex-col gap-1.5">
                    <span className="w-fit px-2 py-0.5 rounded-[10px] border border-[#65aae0] text-[#65aae0] text-[10px] font-medium uppercase truncate max-w-full">
                      {item.tag}
                    </span>
                    <span className="text-[11px] text-[#8a8a8a]">{item.date}</span>
                    <div className="text-[13px] leading-4 font-semibold text-[#282828] line-clamp-2">
                      {item.title}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="min-[551px]:hidden">
            {newsList[mobileNewsIdx] && (
              <div
                onClick={() => setSelectedNews(newsList[mobileNewsIdx])}
                className="rounded-[20px] bg-white shadow-[0_2px_10px_rgba(0,0,0,0.08)] overflow-hidden cursor-pointer"
              >
                <div className="relative h-[190px]">
                  <img
                    src={newsList[mobileNewsIdx].image}
                    alt={newsList[mobileNewsIdx].title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-4">
                  <span className="inline-block px-3 py-0.5 rounded-[12px] border border-[#65aae0] text-[#65aae0] text-[11px] font-medium uppercase mb-2">
                    {newsList[mobileNewsIdx].tag}
                  </span>
                  <div className="text-[12px] text-[#8a8a8a] mb-1">
                    {newsList[mobileNewsIdx].date}
                  </div>
                  <div className="text-[15px] font-semibold text-[#282828]">
                    {newsList[mobileNewsIdx].title}
                  </div>
                </div>
              </div>
            )}
            <div className="flex items-center justify-center gap-4 mt-3">
              <button
                type="button"
                aria-label="Предыдущая новость"
                onClick={() => setMobileNewsIdx((prev) => (prev - 1 + 4) % 4)}
                className="text-[#65aae0] p-1 cursor-pointer"
              >
                <SliderArrowLeftIcon className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-1.5">
                {[0, 1, 2, 3].map((dot) => (
                  <button
                    key={dot}
                    type="button"
                    aria-label={`Новость ${dot + 1}`}
                    onClick={() => setMobileNewsIdx(dot)}
                    className={`w-2 h-2 rounded-full ${
                      dot === mobileNewsIdx ? "bg-[#65aae0]" : "bg-[#dedede]"
                    }`}
                  />
                ))}
              </div>
              <button
                type="button"
                aria-label="Следующая новость"
                onClick={() => setMobileNewsIdx((prev) => (prev + 1) % 4)}
                className="text-[#65aae0] p-1 cursor-pointer"
              >
                <SliderArrowRightIcon className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex justify-end max-[550px]:justify-center mt-4">
            <a
              href="/news/"
              className="text-[14px] text-[#65aae0] hover:text-[#1473e6] hover:underline font-medium"
            >
              Посмотреть все
            </a>
          </div>
        </div>

        {/* 6. WORK RESULTS MAP SECTION */}
        <section className="mb-16 max-[834px]:mb-12">
          <h2 className="text-[26px] max-[834px]:text-[18px] max-[550px]:text-[24px] leading-8 font-semibold text-[#282828] mb-2">
            Результаты работы
          </h2>
          <p className="text-[16px] text-[#282828] mb-5">
            Ознакомиться с результатами работы платформы можно на карте. Здесь отмечены
            идеи, предложенные жителями и реализованные городом.
          </p>

          <MoscowResultsMap />

          <div className="flex justify-end max-[550px]:justify-stretch mt-4">
            <a
              href="/archive/"
              className="inline-flex items-center justify-center px-6 py-2.5 max-[550px]:w-full rounded-[8px] bg-[#65aae0] hover:bg-[#3c8de2] text-white text-[14px] font-medium uppercase tracking-wide transition-colors"
            >
              ОТЧЕТЫ О РАБОТЕ ПЛАТФОРМЫ
            </a>
          </div>
        </section>

        {/* 7. CONFIRM IDEA REALIZATION SECTION */}
        <div className="mb-16 max-[834px]:mb-12">
          <h2 className="text-[26px] max-[834px]:text-[18px] max-[550px]:text-[24px] leading-8 font-semibold text-[#282828] mb-4">
            Подтверждайте реализацию идей
          </h2>

          <div className="flex flex-col min-[961px]:flex-row justify-between items-start gap-8 mb-6">
            <div className="w-full min-[961px]:w-[380px]">
              <p className="text-[16px] leading-6 text-[#282828] mb-4">
                Делитесь уникальными фотографиями реализованных идей! За опубликованные
                снимки можно получить до 1000 баллов в месяц.
              </p>
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                className="inline-flex items-center justify-center max-[550px]:w-full px-6 py-2.5 rounded-[8px] bg-[#65aae0] hover:bg-[#3c8de2] text-white text-[14px] font-medium uppercase tracking-wide transition-colors cursor-pointer"
              >
                ЗАГРУЗИТЬ ФОТО
              </button>
            </div>

            <div className="w-full min-[961px]:flex-1">
              <div className="hidden min-[551px]:grid grid-cols-3 gap-6 relative pb-5">
                <div className="absolute left-3 right-12 bottom-1.5 h-[2px] bg-[#65aae0]" />
                {[
                  { num: "01", label: "СДЕЛАЙТЕ ФОТО" },
                  { num: "02", label: "ЗАГРУЗИТЕ ФОТО" },
                  { num: "03", label: "ПОЛУЧИТЕ НАГРАДУ" },
                ].map((step) => (
                  <div key={step.num} className="relative">
                    <div className="flex items-center gap-2.5">
                      <span className="text-[64px] max-[834px]:text-[40px] font-bold text-[#1473e6] leading-[54px] max-[834px]:leading-[44px]">
                        {step.num}
                      </span>
                      <span className="text-[12px] font-semibold uppercase text-[#65aae0] leading-tight">
                        {step.label}
                      </span>
                    </div>
                    <span className="absolute left-0 -bottom-[21px] w-2.5 h-2.5 rounded-full bg-[#65aae0]" />
                  </div>
                ))}
              </div>

              <div className="min-[551px]:hidden flex flex-col gap-5 relative pl-6 my-2">
                <div className="absolute left-1.5 top-3 bottom-3 w-[2px] bg-[#65aae0]" />
                {[
                  { num: "01", label: "СДЕЛАЙТЕ ФОТО" },
                  { num: "02", label: "ЗАГРУЗИТЕ ФОТО" },
                  { num: "03", label: "ПОЛУЧИТЕ НАГРАДУ" },
                ].map((step) => (
                  <div key={step.num} className="relative flex items-center gap-3">
                    <span className="absolute -left-[22px] w-2.5 h-2.5 rounded-full bg-[#65aae0]" />
                    <span className="text-[40px] font-bold text-[#1473e6] leading-none">
                      {step.num}
                    </span>
                    <span className="text-[12px] font-semibold uppercase text-[#65aae0] leading-tight">
                      {step.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="overflow-hidden">
            <div
              className="flex gap-6 transition-transform duration-300 ease-out"
              style={{ transform: `translateX(-${galleryOffset * 100}%)` }}
            >
              {gallery.slice(0, 18).map((item) => (
                <div
                  key={item.id}
                  onClick={() => setSelectedGallery(item)}
                  className="relative shrink-0 w-full min-[551px]:w-[calc(50%-12px)] min-[1025px]:w-[calc((100%-48px)/3)] aspect-square rounded-[24px] overflow-hidden cursor-pointer group shadow-[0_2px_10px_rgba(0,0,0,0.08)]"
                >
                  <img
                    src={item.image}
                    alt={item.title}
                    loading="eager"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                  {item.type === "video" && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <div className="w-16 h-16 rounded-full bg-white/85 flex items-center justify-center text-[#282828] shadow-md">
                        <Play className="w-7 h-7 fill-current ml-0.5" />
                      </div>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={(e) => handleGalleryLike(item.id, e)}
                    aria-label={`Нравится (${item.likes})`}
                    className="absolute top-4 right-4 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#ff5f76] hover:opacity-95 text-white text-[14px] font-medium transition-colors cursor-pointer"
                  >
                    <HeartIcon className="w-4 h-4" filled={item.likedByMe} />
                    <span>{item.likes}</span>
                  </button>
                  <div className="absolute bottom-4 left-4 right-4 text-white flex flex-col items-start">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedGallery(item);
                      }}
                      className="text-left text-[11px] text-white/80 cursor-pointer"
                    >
                      {item.author}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedGallery(item);
                      }}
                      className="text-left text-[14px] leading-5 font-semibold line-clamp-2 mb-1.5 cursor-pointer"
                    >
                      {item.title}
                    </button>
                    <a
                      href={`/ideas/?tag=${encodeURIComponent(item.tag)}`}
                      onClick={(e) => e.stopPropagation()}
                      className="inline-block px-2.5 py-1 rounded-[12px] bg-[#ffffff29] backdrop-blur-xs text-[11px] font-medium uppercase truncate max-w-[85%]"
                    >
                      {item.tag}
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="relative flex items-center justify-center mt-5">
            <div className="flex items-center gap-4">
              <button
                type="button"
                aria-label="Предыдущие фото"
                onClick={() =>
                  setGalleryOffset((prev) =>
                    prev === 0 ? Math.max(0, 2) : prev - 1
                  )
                }
                className="text-[#65aae0] hover:text-[#1473e6] p-1 cursor-pointer"
              >
                <SliderArrowLeftIcon className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-1.5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={`Страница ${i + 1}`}
                    onClick={() => setGalleryOffset(i % 3)}
                    className={`w-2 h-2 rounded-full cursor-pointer ${
                      i === galleryOffset % 5
                        ? "bg-[#65aae0]"
                        : "bg-[#dedede]"
                    }`}
                  />
                ))}
              </div>
              <button
                type="button"
                aria-label="Следующие фото"
                onClick={() =>
                  setGalleryOffset((prev) => (prev + 1) % 3)
                }
                className="text-[#65aae0] hover:text-[#1473e6] p-1 cursor-pointer"
              >
                <SliderArrowRightIcon className="w-4 h-4" />
              </button>
            </div>

            <a
              href="/ideas/"
              className="hidden min-[551px]:inline-block absolute right-0 text-[14px] text-[#65aae0] hover:text-[#1473e6] hover:underline font-medium"
            >
              Посмотреть все
            </a>
          </div>
          <div className="flex min-[551px]:hidden justify-center mt-2">
            <a
              href="/ideas/"
              className="text-[14px] text-[#65aae0] hover:underline font-medium"
            >
              Посмотреть все
            </a>
          </div>
        </div>

        {/* 8. EXTERNAL MOSCOW PORTALS STRIP */}
        <div className="mb-16 max-[834px]:mb-10">
          <div className="grid grid-cols-2 min-[551px]:grid-cols-4 min-[1025px]:grid-cols-7 gap-6 max-[834px]:gap-4">
            {EXTERNAL_PORTALS.map((portal) => (
              <a
                key={portal.id}
                href={portal.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-row min-[1025px]:flex-col items-center gap-3 text-left min-[1025px]:text-center group"
              >
                <div className="transition-transform group-hover:scale-105 shrink-0">
                  <ExternalPlatformIcon id={portal.id} />
                </div>
                <span className="text-[14px] max-[834px]:text-[13px] max-[550px]:text-[12px] leading-4 text-[#282828] group-hover:text-[#65aae0] transition-colors">
                  {portal.name}
                </span>
              </a>
            ))}
          </div>
        </div>
      </div>

      {/* Idea Detail & Comments Modal */}
      <IdeaDetailDialog
        idea={selectedIdea}
        open={Boolean(selectedIdea)}
        onOpenChange={(open) => !open && setSelectedIdea(null)}
        onVote={handleVote}
        onAddComment={handleAddComment}
      />

      {/* Confirm Realization Modal */}
      <ConfirmPhotoDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        onSubmitted={handlePhotoSubmitted}
      />

      {/* News Reader Modal */}
      <Dialog
        open={Boolean(selectedNews)}
        onOpenChange={(open) => !open && setSelectedNews(null)}
      >
        <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto rounded-[24px] p-6 bg-white">
          {selectedNews && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-3 mb-1">
                  <span className="px-3 py-0.5 rounded-[12px] border border-[#65aae0] text-[#65aae0] text-[11px] font-medium uppercase">
                    {selectedNews.tag}
                  </span>
                  <span className="text-[12px] text-[#8a8a8a]">
                    {selectedNews.date}
                  </span>
                </div>
                <DialogTitle className="text-[22px] leading-7 font-semibold text-[#282828]">
                  {selectedNews.title}
                </DialogTitle>
                <DialogDescription className="text-[14px] text-[#575756]">
                  {selectedNews.summary}
                </DialogDescription>
              </DialogHeader>
              <div className="rounded-[16px] overflow-hidden my-2 aspect-[16/9]">
                <img
                  src={selectedNews.image}
                  alt={selectedNews.title}
                  className="w-full h-full object-cover"
                />
              </div>
              <p className="text-[15px] leading-6 text-[#282828]">
                {selectedNews.content}
              </p>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Gallery Lightbox Modal */}
      <Dialog
        open={Boolean(selectedGallery)}
        onOpenChange={(open) => !open && setSelectedGallery(null)}
      >
        <DialogContent className="sm:max-w-[560px] rounded-[24px] p-6 bg-white">
          {selectedGallery && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2 mb-1">
                  <span className="px-2.5 py-0.5 rounded-[10px] bg-[#eefbff] text-[#1473e6] text-[11px] font-semibold uppercase">
                    {selectedGallery.tag}
                  </span>
                  <span className="text-[12px] text-[#8a8a8a]">
                    {selectedGallery.date}
                  </span>
                </div>
                <DialogTitle className="text-[20px] font-semibold text-[#282828]">
                  {selectedGallery.title}
                </DialogTitle>
                <DialogDescription className="text-[13px] text-[#8a8a8a]">
                  Автор фото: {selectedGallery.author} · {selectedGallery.district}, {selectedGallery.address}
                </DialogDescription>
              </DialogHeader>
              <div className="rounded-[16px] overflow-hidden aspect-[4/3] my-2">
                <img
                  src={selectedGallery.image}
                  alt={selectedGallery.title}
                  className="w-full h-full object-cover"
                />
              </div>
              {selectedGallery.comment && (
                <p className="text-[14px] leading-5 text-[#282828]">
                  {selectedGallery.comment}
                </p>
              )}
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => handleGalleryLike(selectedGallery.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-white text-[14px] font-medium cursor-pointer ${
                    selectedGallery.likedByMe ? "bg-[#ff5f76]" : "bg-[#ff5f76]/85"
                  }`}
                >
                  <HeartIcon className="w-4 h-4" filled={selectedGallery.likedByMe} />
                  <span>Нравится ({selectedGallery.likes})</span>
                </button>
                <a
                  href="/ideas/"
                  className="text-[14px] text-[#65aae0] hover:underline font-medium"
                >
                  Все фото в галерее
                </a>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
