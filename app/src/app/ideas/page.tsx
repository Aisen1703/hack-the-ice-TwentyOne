"use client";

import React, { useEffect, useMemo, useState } from "react";
import { PageShell } from "@/components/PageShell";
import { ConfirmPhotoDialog } from "@/components/ConfirmPhotoDialog";
import { INITIAL_GALLERY, INITIAL_STATS } from "@/lib/seed-data";
import {
  getGalleryItems,
  getGalleryTags,
  getPlatformStats,
  toggleGalleryLike,
} from "@/lib/api";
import { GalleryItem } from "@/lib/types";
import { HeartIcon } from "@/components/icons/CrowdIcons";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Info, Play, Search, SlidersHorizontal } from "lucide-react";

function formatNumber(n: number): string {
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export default function IdeasGalleryPage() {
  const [items, setItems] = useState<GalleryItem[]>(INITIAL_GALLERY);
  const [tags, setTags] = useState<string[]>([]);
  const [photosStat, setPhotosStat] = useState(INITIAL_STATS.galleryPhotos);

  const [search, setSearch] = useState("");
  const [tagFilter, setTagFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "photo" | "video">("all");
  const [sortOrder, setSortOrder] = useState<"popular" | "newest">("newest");
  const [visibleCount, setVisibleCount] = useState(18);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<GalleryItem | null>(null);
  const [infoModal, setInfoModal] = useState<"conditions" | "moderation" | null>(
    null
  );

  useEffect(() => {
    setItems(getGalleryItems());
    setTags(getGalleryTags());
    setPhotosStat(getPlatformStats().galleryPhotos);
  }, []);

  const filteredItems = useMemo(() => {
    let list = [...items];
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.address.toLowerCase().includes(q) ||
          item.author.toLowerCase().includes(q) ||
          item.tag.toLowerCase().includes(q)
      );
    }
    if (tagFilter !== "all") {
      list = list.filter((item) => item.tag === tagFilter);
    }
    if (typeFilter !== "all") {
      list = list.filter((item) => item.type === typeFilter);
    }
    if (sortOrder === "popular") {
      list.sort((a, b) => b.likes - a.likes);
    }
    return list;
  }, [items, search, tagFilter, typeFilter, sortOrder]);

  function handleLike(id: string, e?: React.MouseEvent) {
    e?.stopPropagation();
    const next = toggleGalleryLike(id);
    setItems(next);
    if (selectedItem && selectedItem.id === id) {
      setSelectedItem(next.find((g) => g.id === id) ?? null);
    }
  }

  function handleConfirmed() {
    setItems(getGalleryItems());
    setTags(getGalleryTags());
    setPhotosStat(getPlatformStats().galleryPhotos);
  }

  return (
    <PageShell>
      <div className="max-w-[1272px] mx-auto px-6 max-[550px]:px-5 pt-8 pb-16">
        <div className="mb-10">
          <h1 className="text-[32px] leading-[40px] max-[834px]:text-[20px] max-[834px]:leading-[24px] max-[550px]:text-[28px] max-[550px]:leading-[32px] font-semibold text-[#282828]">
            Галерея реализованных идей
          </h1>

          <div className="text-[18px] max-[834px]:text-[14px] leading-[26px] text-[#282828] mt-3">
            В галерее вы можете увидеть, как предложения москвичей становятся реальностью
            и влияют на развитие города. Участвуйте в жизни столицы и подтверждайте
            реализацию идей, предложенных на платформе! Ознакомьтесь с{" "}
            <button
              type="button"
              onClick={() => setInfoModal("conditions")}
              className="text-[#0052CC] hover:underline cursor-pointer"
            >
              основными условиями
            </button>{" "}
            и{" "}
            <button
              type="button"
              onClick={() => setInfoModal("moderation")}
              className="text-[#0052CC] hover:underline cursor-pointer"
            >
              правилами модерации
            </button>
            .
          </div>

          {/* 3 Big Blue Stats */}
          <div className="grid grid-cols-1 min-[551px]:grid-cols-3 gap-6 mt-8 mb-6 text-center">
            <div>
              <div className="text-[40px] max-[834px]:text-[30px] font-bold text-[#0052CC] leading-tight">
                &gt;{formatNumber(photosStat)}
              </div>
              <div className="text-[13px] text-[#8a8a8a] mt-1">
                фотографий опубликовано
              </div>
            </div>

            <div>
              <div className="text-[40px] max-[834px]:text-[30px] font-bold text-[#0052CC] leading-tight">
                {INITIAL_STATS.openForConfirmation} идей
              </div>
              <div className="text-[13px] text-[#8a8a8a] mt-1">
                открыты для подтверждения
              </div>
            </div>

            <div>
              <div className="inline-flex items-center justify-center gap-2 text-[40px] max-[834px]:text-[30px] font-bold text-[#0052CC] leading-tight">
                <span>До 1000</span>
                <span
                  className="inline-block w-6 h-6 rotate-45 rounded-[4px] bg-gradient-to-br from-[#059669] to-[#0a8d61]"
                  aria-hidden="true"
                />
              </div>
              <div className="flex items-center justify-center gap-1 text-[13px] text-[#8a8a8a] mt-1">
                <span>баллов вы сможете получить, подтверждая идеи</span>
                <Tooltip>
                  <TooltipTrigger
                    aria-label="Информация о баллах"
                    className="text-[#8a8a8a] hover:text-[#0052CC] cursor-pointer"
                  >
                    <Info className="w-3.5 h-3.5" />
                  </TooltipTrigger>
                  <TooltipContent className="max-w-[240px]">
                    Баллы начисляются за подтверждённые фотографии после проверки
                  </TooltipContent>
                </Tooltip>
              </div>
            </div>
          </div>

          {/* Upload CTA */}
          <div className="mb-6">
            <Button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="h-11 px-7 max-[550px]:w-full rounded-[12px] bg-[#0052CC] hover:bg-[#0043A8] text-white font-medium text-[14px] uppercase tracking-wide cursor-pointer"
            >
              ЗАГРУЗИТЬ ФОТО
            </Button>
          </div>

          {/* Search + Filters Bar */}
          <div className="flex flex-col min-[901px]:flex-row items-stretch min-[901px]:items-center gap-3 mb-7">
            <div className="relative flex-1">
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Поиск по идее, адресу, автору"
                placeholder="Поиск по идее, адресу, автору"
                className="h-[46px] rounded-[16px] bg-[#f7f7f7] border-[#f7f7f7] pl-4 pr-11 text-[14px]"
              />
              <Search className="w-4 h-4 text-[#282828] absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            <div className="flex min-[551px]:hidden items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileFiltersOpen((v) => !v)}
                aria-label="Фильтры"
                className="w-11 h-11 rounded-[12px] border border-[#dedede] flex items-center justify-center text-[#282828] cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
              <div className="flex-1">
                <Select
                  name="Сортировка мобильная"
                  value={sortOrder}
                  onValueChange={(val) =>
                    setSortOrder((val as "popular" | "newest") ?? "newest")
                  }
                >
                  <SelectTrigger
                    aria-label="Сортировка"
                    className="w-full h-11 rounded-[12px] border-[#dedede]"
                  >
                    <SelectValue placeholder="Сортировка" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="newest">Сначала новые</SelectItem>
                    <SelectItem value="popular">По популярности</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div
              className={`${
                mobileFiltersOpen ? "grid" : "hidden min-[551px]:grid"
              } grid-cols-1 min-[551px]:grid-cols-3 gap-3 min-[901px]:w-[460px]`}
            >
              <Select
                name="Фильтр по тегам"
                value={tagFilter}
                onValueChange={(val) => setTagFilter(val ?? "all")}
              >
                <SelectTrigger
                  aria-label="Теги"
                  className="w-full h-[46px] rounded-[16px] border-[#dedede] text-[14px]"
                >
                  <SelectValue placeholder="Теги">
                    {tagFilter === "all" ? "Теги" : tagFilter}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Все теги</SelectItem>
                  {tags.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                name="Фильтр по типу"
                value={typeFilter}
                onValueChange={(val) =>
                  setTypeFilter((val as "all" | "photo" | "video") ?? "all")
                }
              >
                <SelectTrigger
                  aria-label="Тип"
                  className="w-full h-[46px] rounded-[16px] border-[#dedede] text-[14px]"
                >
                  <SelectValue placeholder="Тип">
                    {typeFilter === "all"
                      ? "Тип"
                      : typeFilter === "photo"
                      ? "Фото"
                      : "Видео"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Все типы</SelectItem>
                  <SelectItem value="photo">Фото</SelectItem>
                  <SelectItem value="video">Видео</SelectItem>
                </SelectContent>
              </Select>

              <Select
                name="Сортировка"
                value={sortOrder}
                onValueChange={(val) =>
                  setSortOrder((val as "popular" | "newest") ?? "newest")
                }
              >
                <SelectTrigger
                  aria-label="Сортировка"
                  className="w-full h-[46px] rounded-[16px] border-[#dedede] text-[14px]"
                >
                  <SelectValue placeholder="Сортировка">
                    {sortOrder === "popular" ? "По популярности" : "Сортировка"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">Сначала новые</SelectItem>
                  <SelectItem value="popular">По популярности</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <section>
          {/* Gallery Grid */}
          {filteredItems.length === 0 ? (
            <div className="py-14 text-center rounded-[24px] bg-[#f7f7f7] border border-[#E5E7EB]">
              <div className="text-[18px] font-medium text-[#282828] mb-2">
                Ничего не найдено
              </div>
              <div className="text-[14px] text-[#8a8a8a] mb-4">
                Попробуйте изменить поисковый запрос или выбранные фильтры
              </div>
              <Button
                type="button"
                onClick={() => {
                  setSearch("");
                  setTagFilter("all");
                  setTypeFilter("all");
                }}
                className="rounded-[10px] bg-[#0052CC] text-white"
              >
                Сбросить фильтры
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-2 min-[551px]:grid-cols-3 min-[835px]:grid-cols-4 gap-6 max-[550px]:gap-3">
              {filteredItems.slice(0, visibleCount).map((item) => (
                <div
                  key={item.id}
                  onClick={() => setSelectedItem(item)}
                  className="group relative rounded-[32px] max-[834px]:rounded-[16px] overflow-hidden cursor-pointer bg-[#f2f4f7] h-[360px] max-[834px]:h-[290px] max-[550px]:h-[230px] shadow-[0_2px_10px_rgba(0,0,0,0.06)]"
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
                      <div className="w-16 h-16 max-[550px]:w-11 max-[550px]:h-11 rounded-full bg-white/85 flex items-center justify-center text-[#282828] shadow-md">
                        <Play className="w-7 h-7 max-[550px]:w-5 max-[550px]:h-5 fill-current ml-0.5" />
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={(e) => handleLike(item.id, e)}
                    aria-label={`Нравится (${item.likes})`}
                    className="absolute top-4 right-4 max-[550px]:top-2.5 max-[550px]:right-2.5 inline-flex items-center gap-1.5 px-3.5 py-1.5 max-[550px]:px-2.5 max-[550px]:py-1 rounded-full bg-[#DC2626] hover:opacity-95 text-white text-[13px] font-medium cursor-pointer transition-colors"
                  >
                    <HeartIcon className="w-3.5 h-3.5" filled={item.likedByMe} />
                    <span>{item.likes}</span>
                  </button>

                  <div className="absolute inset-x-0 bottom-0 p-5 text-white flex flex-col items-start">
                    <button
                      type="button"
                      onClick={() => setSelectedItem(item)}
                      className="text-left text-[12px] text-white/80 mb-1 cursor-pointer"
                    >
                      {item.author}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedItem(item)}
                      className="text-left text-[14px] leading-5 font-semibold line-clamp-2 mb-2 cursor-pointer"
                    >
                      {item.title}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setTagFilter(item.tag);
                      }}
                      className="inline-block px-2.5 py-0.5 rounded-[12px] bg-[#ffffff29] backdrop-blur-xs text-[10px] font-medium uppercase tracking-wide text-white cursor-pointer"
                    >
                      {item.tag}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {filteredItems.length > visibleCount && (
            <div className="flex justify-center mt-8">
              <Button
                type="button"
                variant="outline"
                onClick={() => setVisibleCount((prev) => prev + 8)}
                className="h-11 px-8 max-[550px]:w-full rounded-[10px] border-[#dedede] text-[#0052CC] hover:text-[#0043A8] hover:border-[#0052CC] font-medium uppercase cursor-pointer"
              >
                ПОКАЗАТЬ ЕЩЕ
              </Button>
            </div>
          )}
        </section>
      </div>

      {/* Confirm Photo Modal */}
      <ConfirmPhotoDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        onSubmitted={handleConfirmed}
      />

      {/* Lightbox Modal */}
      <Dialog
        open={Boolean(selectedItem)}
        onOpenChange={(open) => !open && setSelectedItem(null)}
      >
        <DialogContent className="sm:max-w-[580px] rounded-[24px] p-6 bg-white">
          {selectedItem && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2 mb-1">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#eefbff] text-[#1473e6] text-[11px] font-semibold uppercase">
                    {selectedItem.tag}
                  </span>
                  <span className="text-[12px] text-[#8a8a8a]">
                    {selectedItem.date}
                  </span>
                </div>
                <DialogTitle className="text-[20px] font-semibold text-[#282828]">
                  {selectedItem.title}
                </DialogTitle>
                <DialogDescription className="text-[13px] text-[#8a8a8a]">
                  Автор фото: {selectedItem.author} · {selectedItem.district},{" "}
                  {selectedItem.address}
                </DialogDescription>
              </DialogHeader>
              <div className="rounded-[16px] overflow-hidden aspect-[4/3] my-2">
                <img
                  src={selectedItem.image}
                  alt={selectedItem.title}
                  className="w-full h-full object-cover"
                />
              </div>
              {selectedItem.comment && (
                <p className="text-[14px] leading-5 text-[#282828]">
                  {selectedItem.comment}
                </p>
              )}
              <div className="flex justify-between items-center pt-2">
                <button
                  type="button"
                  onClick={() => handleLike(selectedItem.id)}
                  className={`inline-flex items-center gap-2 px-5 py-2 rounded-full text-white text-[14px] font-medium cursor-pointer ${
                    selectedItem.likedByMe ? "bg-[#DC2626]" : "bg-[#DC2626]/85"
                  }`}
                >
                  <HeartIcon className="w-4 h-4" filled={selectedItem.likedByMe} />
                  <span>Нравится ({selectedItem.likes})</span>
                </button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Info Modal */}
      <Dialog
        open={Boolean(infoModal)}
        onOpenChange={(open) => !open && setInfoModal(null)}
      >
        <DialogContent className="sm:max-w-[500px] rounded-[24px] p-6 bg-white">
          <DialogHeader>
            <DialogTitle className="text-[20px] font-semibold text-[#282828]">
              {infoModal === "conditions"
                ? "Основные условия участия"
                : "Правила модерации фотографий"}
            </DialogTitle>
          </DialogHeader>
          <ul className="flex flex-col gap-2.5 text-[14px] leading-6 text-[#282828] list-disc pl-5 mt-1">
            {infoModal === "conditions" ? (
              <>
                <li>Выберите идею из списка открытых для подтверждения объектов.</li>
                <li>Сделайте качественное фото, на котором виден результат реализации.</li>
                <li>Загрузите фото и укажите точный адрес — после модерации вы получите баллы.</li>
              </>
            ) : (
              <>
                <li>Фотография должна быть сделана лично вами и соответствовать объекту.</li>
                <li>Изображение должно быть чётким, без посторонних надписей и рекламы.</li>
                <li>В кадре должен отчётливо читаться элемент благоустройства или проводимое мероприятие.</li>
              </>
            )}
          </ul>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
