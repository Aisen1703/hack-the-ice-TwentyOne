"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PageShell } from "@/components/PageShell";
import { DISTRICTS, SPHERES } from "@/lib/seed-data";
import { createIdea, findSimilarIdeas, getSpheres } from "@/lib/api";
import { IdeaItem } from "@/lib/types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AlertCircle, CheckCircle2, Lightbulb, Sparkles, Upload } from "lucide-react";

const SPHERE_IMAGES: Record<string, string> = {
  tram: "/images/promo-tram.jpg",
  dpir: "/images/news-metro.jpg",
  transport: "/images/hero-bus-stop.jpg",
  pets: "/images/promo-dog.jpg",
  sport: "/images/news-sport.jpg",
  molodezh: "/images/promo-volunteer.jpg",
  volunteer: "/images/promo-volunteer.jpg",
  culture: "/images/gallery-concert.jpg",
  improvement: "/images/hero-dream-city.jpg",
  parks: "/images/gallery-pingpong.jpg",
  movement: "/images/news-crosswalk.jpg",
  bicycle: "/images/gallery-pingpong.jpg",
  social: "/images/gallery-longevity.jpg",
  railway: "/images/news-metro.jpg",
  digital: "/images/about-register.jpg",
  ecology: "/images/gallery-craft.jpg",
  metro: "/images/news-metro.jpg",
  holidays: "/images/special-ny2026.jpg",
};

function ProposeContent() {
  const searchParams = useSearchParams();
  const spheres = getSpheres();

  const [formOpen, setFormOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);

  const [sphereSlug, setSphereSlug] = useState(spheres[0].slug);
  const [theme, setTheme] = useState(spheres[0].themes[0]);
  const [district, setDistrict] = useState(DISTRICTS[0]);
  const [address, setAddress] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [author, setAuthor] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [createdIdea, setCreatedIdea] = useState<IdeaItem | null>(null);

  useEffect(() => {
    const qSphere = searchParams.get("sphere");
    const qTheme = searchParams.get("theme");
    const qOpen = searchParams.get("open");
    if (qSphere) {
      const found = spheres.find((s) => s.slug === qSphere);
      if (found) {
        setSphereSlug(found.slug);
        setTheme(
          qTheme && found.themes.includes(qTheme) ? qTheme : found.themes[0]
        );
        setFormOpen(true);
      }
    } else if (qOpen === "true") {
      setFormOpen(true);
    }
  }, [searchParams, spheres]);

  const currentSphere = useMemo(
    () => spheres.find((s) => s.slug === sphereSlug) ?? spheres[0],
    [spheres, sphereSlug]
  );

  const similarIdeas = useMemo(() => {
    const query = `${title} ${description}`.trim();
    if (query.length < 4) return [];
    return findSimilarIdeas(query, sphereSlug);
  }, [title, description, sphereSlug]);

  function openForSphere(slug: string, selectedTheme?: string) {
    const found = spheres.find((s) => s.slug === slug) ?? spheres[0];
    setSphereSlug(found.slug);
    setTheme(selectedTheme ?? found.themes[0]);
    setCreatedIdea(null);
    setFormOpen(true);
  }

  function handleSphereChange(nextSlug: string) {
    setSphereSlug(nextSlug);
    const found = spheres.find((s) => s.slug === nextSlug);
    if (found) setTheme(found.themes[0]);
  }

  function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPhotos((prev) => [...prev.slice(0, 2), reader.result as string]);
      }
    };
    reader.readAsDataURL(file);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;
    const idea = createIdea({
      title,
      description,
      sphereSlug,
      theme,
      district,
      address,
      author,
      photos,
    });
    setCreatedIdea(idea);
    setTitle("");
    setDescription("");
    setAddress("");
    setPhotos([]);
  }

  return (
    <div className="max-w-[1272px] mx-auto px-6 max-[550px]:px-5 pt-8 pb-16">
      <div className="text-[60px] leading-[72px] max-[768px]:text-[50px] max-[768px]:leading-[60px] max-[500px]:text-[40px] max-[500px]:leading-[44px] font-bold text-[#282828] tracking-[-0.5px]">
        Предложить идею
      </div>

      <div className="text-[18px] max-[834px]:text-[16px] leading-7 text-[#282828] mt-5 max-w-[1140px]">
        Вы можете участвовать в жизни города, предлагая свои идеи по его развитию, в любое
        удобное для вас время. Ознакомьтесь с{" "}
        <button
          type="button"
          onClick={() => setRulesOpen(true)}
          className="text-[#0052CC] hover:underline cursor-pointer"
        >
          правилами обработки идей
        </button>
        , выберите интересующую вас тему из списка ниже и опишите ваше предложение.
        Лучшие идеи обязательно реализуют.
      </div>

      {/* Dream City Promo Banner */}
      <div className="mt-6 rounded-[24px] overflow-hidden relative bg-[#eff6fc] border border-[#dceefa]">
        <div className="grid grid-cols-1 min-[700px]:grid-cols-[1.2fr_1fr] items-center">
          <div className="p-7 max-[550px]:p-5 flex flex-col min-[700px]:flex-row items-start min-[700px]:items-center justify-between gap-5">
            <div>
              <div className="text-[28px] max-[550px]:text-[22px] font-extrabold text-[#1473e6] leading-tight">
                ГОРОД ИДЕЙ —
                <br />
                ГОРОД <span className="text-[#0052CC] italic font-semibold">Мечты</span>
              </div>
            </div>
            <div>
              <div className="text-[16px] font-medium text-[#282828] mb-3">
                Найди идеи — получи <strong className="text-[#1473e6]">награду</strong>
              </div>
              <a
                href="/specialprojects/"
                className="inline-flex items-center justify-center px-8 py-2 rounded-full bg-[#1473e6] hover:bg-[#0f5ec0] text-white text-[13px] font-semibold uppercase tracking-wide"
              >
                ИГРАТЬ
              </a>
            </div>
          </div>
          <div className="relative h-[150px] min-[700px]:h-[175px] overflow-hidden">
            <img
              src="/images/hero-dream-city.jpg"
              alt="Город идей — Город мечты"
              loading="eager"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 pointer-events-none" style={{ backgroundColor: "rgba(28, 28, 28, 0.3)" }} />
          </div>
        </div>
      </div>

      <div className="mt-6">
        <Button
          type="button"
          onClick={() => {
            setCreatedIdea(null);
            setFormOpen(true);
          }}
          className="h-11 px-7 rounded-[8px] bg-[#0052CC] hover:bg-[#0043A8] text-white font-medium text-[14px] uppercase tracking-wide cursor-pointer"
        >
          ПРЕДЛОЖИТЬ ИДЕЮ
        </Button>
      </div>

      {/* 18 Sphere Cards 2-col Grid inside semantic section */}
      <section className="grid grid-cols-1 min-[901px]:grid-cols-2 gap-6 mt-6">
        {spheres.map((sphere) => (
          <div
            key={sphere.slug}
            className="bg-white rounded-[8px] shadow-[0_2px_10px_rgba(0,0,0,0.08)] overflow-hidden flex flex-col min-[551px]:flex-row min-h-[243px]"
          >
            <button
              type="button"
              onClick={() => openForSphere(sphere.slug)}
              className="relative w-full min-[551px]:w-[208px] min-[551px]:max-w-[208px] h-[190px] min-[551px]:h-auto shrink-0 overflow-hidden cursor-pointer group"
            >
              <img
                src={SPHERE_IMAGES[sphere.slug] || "/images/hero-dream-city.jpg"}
                alt={sphere.name}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <span className="absolute inset-x-0 bottom-0 h-6 bg-[#1c1c1c4d]" />
            </button>

            <div className="flex-1 p-5 min-[551px]:py-[11px] min-[551px]:px-5 flex flex-col justify-between min-w-0">
              <div>
                <div className="mb-1.5">
                  <button
                    type="button"
                    onClick={() => openForSphere(sphere.slug)}
                    className="text-left text-[24px] max-[550px]:text-[20px] leading-8 font-semibold text-[#282828] hover:text-[#0052CC] transition-colors cursor-pointer"
                  >
                    <span>{sphere.name}</span>
                    {sphere.isNew && (
                      <>
                        {" "}
                        <span className="ml-2 inline-block align-middle px-2 py-0.5 rounded-[4px] border border-[#0052CC] text-[#0052CC] text-[10px] font-semibold uppercase">
                          НОВОЕ
                        </span>
                      </>
                    )}
                  </button>
                </div>
                <p className="text-[12px] leading-[18px] text-[#282828]/85 line-clamp-3 m-0">
                  {sphere.description}
                </p>
              </div>

              <ul className="mt-3 max-h-[92px] overflow-y-auto pr-2 flex flex-col gap-1 list-none p-0 m-0">
                {sphere.themes.map((t) => (
                  <li key={t}>
                    <button
                      type="button"
                      onClick={() => openForSphere(sphere.slug, t)}
                      className="text-left text-[13px] leading-[18px] text-[#0052CC] hover:text-[#1473e6] hover:underline cursor-pointer truncate w-full"
                    >
                      {t}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ))}
      </section>

      {/* Propose Idea Form Modal with Similar Ideas Check */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-[640px] max-h-[92vh] overflow-y-auto rounded-[24px] p-6 bg-white">
          <DialogHeader>
            <DialogTitle className="text-[22px] font-semibold text-[#282828] flex items-center gap-2">
              <Lightbulb className="w-5 h-5 text-[#0052CC]" />
              <span>Предложить идею</span>
            </DialogTitle>
            <DialogDescription className="text-[14px] text-[#8a8a8a]">
              Выберите сферу и тему, опишите ваше предложение и проверьте похожие идеи
            </DialogDescription>
          </DialogHeader>

          {createdIdea ? (
            <div className="flex flex-col items-center text-center gap-4 py-6">
              <div className="w-14 h-14 rounded-full bg-[#059669]/15 text-[#059669] flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div>
                <div className="text-[20px] font-semibold text-[#282828] mb-1">
                  Идея «{createdIdea.title}» отправлена!
                </div>
                <div className="text-[14px] text-[#8a8a8a]">
                  Она уже доступна в разделе «Оценить идею» и во вкладке «Мои идеи».
                </div>
              </div>
              <div className="flex flex-wrap gap-3 justify-center">
                <a
                  href="/votes/?mine=true"
                  className="inline-flex items-center justify-center h-11 px-6 rounded-[12px] bg-[#0052CC] hover:bg-[#0043A8] text-white text-[14px] font-medium uppercase"
                >
                  Перейти к моим идеям
                </a>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCreatedIdea(null)}
                  className="h-11 px-6 rounded-[12px] border-[#dedede]"
                >
                  Предложить еще одну
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-4 mt-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[14px] font-medium text-[#282828]">
                    Сфера
                  </label>
                  <Select
                    name="Выбор сферы"
                    value={sphereSlug}
                    onValueChange={(val) => val && handleSphereChange(val)}
                  >
                    <SelectTrigger className="w-full h-11 rounded-[12px] border-[#dedede]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SPHERES.map((s) => (
                        <SelectItem key={s.slug} value={s.slug}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[14px] font-medium text-[#282828]">
                    Тема
                  </label>
                  <Select
                    name="Выбор темы"
                    value={theme}
                    onValueChange={(val) => val && setTheme(val)}
                  >
                    <SelectTrigger className="w-full h-11 rounded-[12px] border-[#dedede]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {currentSphere.themes.map((t) => (
                        <SelectItem key={t} value={t}>
                          {t}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[14px] font-medium text-[#282828]">
                    Административный округ
                  </label>
                  <Select
                    name="Выбор округа"
                    value={district}
                    onValueChange={(val) => val && setDistrict(val)}
                  >
                    <SelectTrigger className="w-full h-11 rounded-[12px] border-[#dedede]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DISTRICTS.map((d) => (
                        <SelectItem key={d} value={d}>
                          {d}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[14px] font-medium text-[#282828]">
                    Адрес или место (необязательно)
                  </label>
                  <Input
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Улица, дом или станция метро"
                    className="h-11 rounded-[12px] border-[#dedede]"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[14px] font-medium text-[#282828]">
                  Заголовок идеи
                </label>
                <Input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Кратко сформулируйте ваше предложение"
                  className="h-11 rounded-[12px] border-[#dedede]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[14px] font-medium text-[#282828]">
                  Описание идеи
                </label>
                <Textarea
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Опишите, что и где нужно улучшить и какую пользу это принесет жителям..."
                  rows={4}
                  className="rounded-[12px] border-[#dedede]"
                />
              </div>

              {similarIdeas.length > 0 && (
                <div className="p-4 rounded-[16px] bg-[#eefbff] border border-[#0052CC]/40">
                  <div className="flex items-center gap-2 text-[14px] font-semibold text-[#1473e6] mb-2">
                    <Sparkles className="w-4 h-4" />
                    <span>Найдены похожие идеи жителей ({similarIdeas.length})</span>
                  </div>
                  <div className="text-[12px] text-[#575756] mb-2.5">
                    Возможно, похожее предложение уже участвует в голосовании. Вы можете поддержать его или отправить своё:
                  </div>
                  <div className="flex flex-col gap-2">
                    {similarIdeas.map((sim) => (
                      <a
                        key={sim.id}
                        href={`/votes/?idea=${sim.id}`}
                        className="block p-2.5 rounded-[10px] bg-white border border-[#dedede] hover:border-[#0052CC] transition-colors"
                      >
                        <div className="text-[13px] font-semibold text-[#282828]">
                          {sim.title}
                        </div>
                        <div className="text-[12px] text-[#8a8a8a] line-clamp-1">
                          {sim.sphereName} · {sim.district} · {sim.likes + sim.dislikes} голосов
                        </div>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[14px] font-medium text-[#282828]">
                    Ваше имя
                  </label>
                  <Input
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    placeholder="Например, Анна К."
                    className="h-11 rounded-[12px] border-[#dedede]"
                  />
                </div>

                <label className="h-11 px-4 rounded-[12px] border border-dashed border-[#0052CC] bg-[#eefbff]/50 flex items-center justify-center gap-2 text-[13px] font-medium text-[#1473e6] cursor-pointer hover:bg-[#eefbff]">
                  <Upload className="w-4 h-4" />
                  <span>
                    {photos.length > 0
                      ? `Прикреплено фото: ${photos.length}`
                      : "Прикрепить фото"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <Button
                type="submit"
                className="w-full h-11 rounded-[12px] bg-[#0052CC] hover:bg-[#0043A8] text-white font-medium uppercase tracking-wide cursor-pointer mt-1"
              >
                Отправить идею
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Moderation Rules Dialog */}
      <Dialog open={rulesOpen} onOpenChange={setRulesOpen}>
        <DialogContent className="sm:max-w-[520px] rounded-[24px] p-6 bg-white">
          <DialogHeader>
            <DialogTitle className="text-[20px] font-semibold text-[#282828] flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-[#0052CC]" />
              <span>Правила обработки идей</span>
            </DialogTitle>
            <DialogDescription className="text-[14px] text-[#8a8a8a]">
              Основные критерии модерации и отбора предложений москвичей
            </DialogDescription>
          </DialogHeader>
          <ul className="flex flex-col gap-2.5 text-[14px] leading-6 text-[#282828] list-disc pl-5">
            <li>Идея должна соответствовать выбранной сфере и теме развития города.</li>
            <li>Предложение должно быть конкретным, реализуемым и относиться к территории Москвы.</li>
            <li>Перед публикацией проверяется наличие дубликатов среди уже выдвинутых инициатив.</li>
            <li>Прошедшие отбор идеи выносятся на открытое голосование жителей, а затем передаются в профильные ведомства для реализации.</li>
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function ProposePage() {
  return (
    <PageShell>
      <Suspense fallback={<div className="max-w-[1272px] mx-auto px-6 py-12">Загрузка...</div>}>
        <ProposeContent />
      </Suspense>
    </PageShell>
  );
}
