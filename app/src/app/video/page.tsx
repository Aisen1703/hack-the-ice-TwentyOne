"use client";

import React, { useMemo, useState } from "react";
import { PageShell } from "@/components/PageShell";
import { getVideos } from "@/lib/api";
import { VideoItem } from "@/lib/types";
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
import { Play, Search } from "lucide-react";

export default function VideoPage() {
  const [search, setSearch] = useState("");
  const [selectedVideo, setSelectedVideo] = useState<VideoItem | null>(null);
  const [page, setPage] = useState(1);

  const videos = useMemo(() => getVideos(search), [search]);
  const perPage = 18;
  const totalPages = Math.max(1, Math.ceil(videos.length / perPage));
  const currentItems = videos.slice((page - 1) * perPage, page * perPage);

  return (
    <PageShell>
      <div className="max-w-[1272px] mx-auto px-6 max-[550px]:px-5 pt-8 pb-16">
        <div className="flex flex-col min-[700px]:flex-row items-start min-[700px]:items-center justify-between gap-4 mb-4">
          <div className="text-[60px] leading-[72px] max-[768px]:text-[50px] max-[500px]:text-[40px] font-bold text-[#282828] tracking-[-0.5px]">
            Видео
          </div>

          <div className="relative w-full min-[700px]:w-[360px]">
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              aria-label="Поиск видео"
              placeholder="Поиск"
              className="h-[46px] rounded-[12px] border-[#dedede] pr-10 text-[15px]"
            />
            <Search className="w-4 h-4 text-[#8a8a8a] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>

        <div className="text-[18px] max-[834px]:text-[16px] leading-7 text-[#282828] mb-8 max-w-[960px]">
          В этом разделе публикуются видео о проектах, реализованных идеях и важных
          событиях в работе платформы Правительства Москвы «Город идей».
        </div>

        <section>
          {currentItems.length === 0 ? (
            <div className="py-12 text-center rounded-[20px] bg-[#f7f7f7] text-[#8a8a8a]">
              По вашему запросу видео не найдено.
            </div>
          ) : (
            <div className="grid grid-cols-1 min-[551px]:grid-cols-3 gap-6 max-[834px]:gap-4">
              {currentItems.map((video) => (
                <div
                  key={video.id}
                  className="max-w-[392px] max-[1024px]:max-w-[348px] w-full mx-auto rounded-[16px] bg-white shadow-[0_2px_10px_rgba(0,0,0,0.08)] overflow-hidden group flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedVideo(video)}
                    aria-label={video.title}
                    className="relative h-[220px] max-[834px]:h-[145px] max-[550px]:h-[175px] w-full overflow-hidden bg-[#f2f4f7] cursor-pointer block text-left"
                  >
                    <img
                      src={video.image}
                      alt={video.title}
                      loading="eager"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-black/20 flex items-center justify-center">
                      <div className="w-[72px] h-[72px] rounded-full bg-white/80 backdrop-blur-xs flex items-center justify-center text-[#282828] shadow-md group-hover:scale-110 transition-transform">
                        <Play className="w-8 h-8 fill-current ml-1" />
                      </div>
                    </div>
                    <span className="absolute bottom-3 right-3 px-2 py-0.5 rounded bg-black/65 text-white text-[11px] font-medium">
                      {video.duration}
                    </span>
                  </button>

                  <div className="p-5 max-[834px]:p-4 flex-1 flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedVideo(video)}
                        className="px-3 py-0.5 rounded-[12px] border border-[#ffb867] text-[#ffb867] text-[11px] font-medium uppercase truncate min-w-0 cursor-pointer"
                      >
                        {video.tag}
                      </button>
                      <span className="text-[12px] text-[#808080] shrink-0">
                        {video.date}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedVideo(video)}
                      className="text-left text-[14px] leading-5 font-semibold text-[#282828] group-hover:text-[#0052CC] transition-colors cursor-pointer"
                    >
                      {video.title}
                    </button>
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
        open={Boolean(selectedVideo)}
        onOpenChange={(open) => !open && setSelectedVideo(null)}
      >
        <DialogContent className="sm:max-w-[620px] rounded-[24px] p-6 bg-white">
          {selectedVideo && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-3 mb-1">
                  <span className="px-3 py-0.5 rounded-[12px] border border-[#ffb867] text-[#e08b1f] text-[11px] font-medium uppercase">
                    {selectedVideo.tag}
                  </span>
                  <span className="text-[12px] text-[#8a8a8a]">
                    {selectedVideo.date} · {selectedVideo.duration}
                  </span>
                </div>
                <DialogTitle className="text-[20px] leading-7 font-semibold text-[#282828]">
                  {selectedVideo.title}
                </DialogTitle>
                <DialogDescription className="text-[14px] text-[#575756]">
                  {selectedVideo.description}
                </DialogDescription>
              </DialogHeader>
              <div className="relative rounded-[16px] overflow-hidden aspect-[16/9] bg-black my-2">
                <img
                  src={selectedVideo.image}
                  alt={selectedVideo.title}
                  className="w-full h-full object-cover opacity-85"
                />
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white bg-black/30">
                  <div className="w-16 h-16 rounded-full bg-[#0052CC] flex items-center justify-center shadow-lg">
                    <Play className="w-7 h-7 fill-current ml-0.5" />
                  </div>
                  <span className="text-[13px] font-medium">
                    Видеорепортаж ({selectedVideo.duration})
                  </span>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
