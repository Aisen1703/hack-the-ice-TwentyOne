"use client";

import React, { useMemo, useState } from "react";
import { PageShell } from "@/components/PageShell";
import { getNews } from "@/lib/api";
import { NewsItem } from "@/lib/types";
import {
  SliderArrowLeftIcon,
  SliderArrowRightIcon,
} from "@/components/icons/CrowdIcons";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Search } from "lucide-react";

export default function NewsPage() {
  const [search, setSearch] = useState("");
  const [selectedNews, setSelectedNews] = useState<NewsItem | null>(null);
  const [page, setPage] = useState(1);

  const newsList = useMemo(() => getNews(search), [search]);
  const perPage = 18;
  const totalPages = Math.max(1, Math.ceil(newsList.length / perPage));
  const currentItems = newsList.slice((page - 1) * perPage, page * perPage);

  return (
    <PageShell>
      <div className="max-w-[1272px] mx-auto px-6 max-[550px]:px-5 pt-8 pb-16">
        <div className="flex flex-col min-[700px]:flex-row items-start min-[700px]:items-center justify-between gap-4 mb-8">
          <div className="text-[60px] leading-[72px] max-[768px]:text-[50px] max-[500px]:text-[40px] font-bold text-[#282828] tracking-[-0.5px]">
            Новости
          </div>

          <div className="relative w-full min-[700px]:w-[360px]">
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              aria-label="Поиск новостей"
              placeholder="Поиск"
              className="h-[46px] rounded-[12px] border-[#dedede] pr-10 text-[15px]"
            />
            <Search className="w-4 h-4 text-[#8a8a8a] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>

        <section>
          {currentItems.length === 0 ? (
            <div className="py-12 text-center rounded-[20px] bg-[#f7f7f7] text-[#8a8a8a]">
              По вашему запросу новостей не найдено.
            </div>
          ) : (
            <div className="grid grid-cols-1 min-[551px]:grid-cols-3 gap-6 max-[834px]:gap-4">
              {currentItems.map((item) => (
                <div
                  key={item.id}
                  className="max-w-[392px] max-[1024px]:max-w-[348px] w-full mx-auto rounded-[16px] bg-white shadow-[0_2px_10px_rgba(0,0,0,0.08)] overflow-hidden group flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedNews(item)}
                    aria-label={item.title}
                    className="relative h-[220px] max-[834px]:h-[145px] max-[550px]:h-[175px] w-full overflow-hidden bg-[#f2f4f7] cursor-pointer block text-left"
                  >
                    <img
                      src={item.image}
                      alt={item.title}
                      loading="eager"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    {item.id === "998" && (
                      <div className="absolute inset-0 bg-gradient-to-r from-white/95 via-white/70 to-transparent p-5 flex flex-col justify-center">
                        <div className="text-[20px] font-bold text-[#ff5834] leading-tight">
                          Хотите так же?
                        </div>
                        <div className="text-[13px] font-medium text-[#282828] mt-1">
                          Заходите в раздел «Предложить идею»
                        </div>
                      </div>
                    )}
                  </button>

                  <div className="p-5 max-[834px]:p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <button
                          type="button"
                          onClick={() => setSelectedNews(item)}
                          className="px-3 py-0.5 rounded-[12px] border border-[#a69cef] text-[#a69cef] text-[11px] font-medium uppercase truncate min-w-0 cursor-pointer"
                        >
                          {item.tag}
                        </button>
                        <span className="text-[12px] text-[#808080] shrink-0">
                          {item.date}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedNews(item)}
                        className="text-left text-[18px] leading-6 font-semibold text-[#282828] group-hover:text-[#0052CC] transition-colors cursor-pointer"
                      >
                        {item.title}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="flex items-center justify-center gap-6 mt-10">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            aria-label="Предыдущая страница"
            className="text-[#0052CC] disabled:text-[#dedede] p-1 cursor-pointer"
          >
            <SliderArrowLeftIcon className="w-5 h-5" />
          </button>
          <span className="text-[14px] text-[#8a8a8a]">
            {page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            aria-label="Следующая страница"
            className="text-[#0052CC] disabled:text-[#dedede] p-1 cursor-pointer"
          >
            <SliderArrowRightIcon className="w-5 h-5" />
          </button>
        </div>
      </div>

      <Dialog
        open={Boolean(selectedNews)}
        onOpenChange={(open) => !open && setSelectedNews(null)}
      >
        <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto rounded-[24px] p-6 bg-white">
          {selectedNews && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-3 mb-1">
                  <span className="px-3 py-0.5 rounded-[12px] border border-[#0052CC] text-[#0052CC] text-[11px] font-medium uppercase">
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
              <div className="rounded-[16px] overflow-hidden aspect-[16/9] my-2">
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
    </PageShell>
  );
}
