"use client";

import React, { useState } from "react";
import { PageShell } from "@/components/PageShell";
import { getArchiveProjects } from "@/lib/api";
import { ArchiveProjectItem } from "@/lib/types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export default function ArchivePage() {
  const projects = getArchiveProjects();
  const [selected, setSelected] = useState<ArchiveProjectItem | null>(null);

  return (
    <PageShell>
      <div className="max-w-[1272px] mx-auto px-6 max-[550px]:px-5 pt-8 pb-20">
        <div className="text-[60px] leading-[72px] max-[768px]:text-[50px] max-[500px]:text-[40px] font-bold text-[#282828] tracking-[-0.5px]">
          Выполненные проекты
        </div>

        <p className="text-[20px] max-[834px]:text-[18px] max-[550px]:text-[16px] leading-7 text-[#282828] mt-5 max-w-[1180px]">
          На платформе уже реализовано <strong>83 проекта</strong>. Жители предлагают
          идеи по развитию столицы и участвуют в обсуждениях. Перспективные идеи после
          экспертного отбора и голосования реализуются, а мнения горожан, высказанные в
          ходе обсуждений, учитываются в работе органов власти.
        </p>

        {/* 4-column staggered archive grid matching original */}
        <section className="grid grid-cols-1 min-[551px]:grid-cols-2 min-[701px]:grid-cols-3 min-[1201px]:grid-cols-4 gap-x-6 gap-y-6 mt-8">
          {projects.map((project) => (
            <div
              key={project.id}
              onClick={() => setSelected(project)}
              className="archive-staggered-item flex flex-col cursor-pointer group max-[550px]:max-w-[280px] max-[550px]:mx-auto w-full"
            >
              {/* Poster Card */}
              <div
                className="relative rounded-[16px] overflow-hidden aspect-[4/3.2] shadow-[0_4px_14px_rgba(0,0,0,0.1)] mb-2.5"
                style={{ backgroundColor: project.accentColor }}
              >
                <img
                  src={project.coverImage}
                  alt={project.title}
                  loading="eager"
                  className="w-full h-full object-cover opacity-80 group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/35 p-4 flex flex-col justify-between">
                  <div>
                    {project.badgeTop && (
                      <span className="inline-block px-3 py-1 rounded-full bg-white text-[#282828] text-[11px] font-semibold mb-2">
                        {project.badgeTop}
                      </span>
                    )}
                    <div className="text-[18px] leading-6 font-extrabold text-white uppercase drop-shadow">
                      {project.title}
                    </div>
                  </div>
                </div>
              </div>

              <div className="text-[12px] text-[#8a8a8a] text-center mb-1">
                {project.period}
              </div>
              <div className="text-[14px] font-bold text-[#282828] text-center group-hover:text-[#65aae0] transition-colors mb-2">
                {project.title}
              </div>

              <div className="w-full py-1.5 px-3 rounded-[4px] bg-[#1473e6] text-white text-[12px] font-semibold text-center mb-2.5">
                {project.resultBadge}
              </div>

              <div className="text-[12px] leading-[18px] text-[#282828] mb-1.5">
                {project.goal}
              </div>
              {project.participantsText && (
                <div className="text-[12px] leading-[18px] text-[#282828] mb-2">
                  {project.participantsText}
                </div>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelected(project);
                }}
                className="text-left text-[12px] font-semibold uppercase text-[#65aae0] group-hover:underline cursor-pointer"
              >
                ПОДРОБНЕЕ О ПРОЕКТЕ
              </button>
            </div>
          ))}
        </section>
      </div>

      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => !open && setSelected(null)}
      >
        <DialogContent className="sm:max-w-[540px] rounded-[24px] p-6 bg-white">
          {selected && (
            <>
              <DialogHeader>
                <div className="text-[12px] text-[#8a8a8a] mb-1">
                  {selected.period}
                </div>
                <DialogTitle className="text-[22px] font-bold text-[#282828]">
                  {selected.title}
                </DialogTitle>
                <DialogDescription className="text-[14px] text-[#1473e6] font-semibold">
                  {selected.resultBadge}
                </DialogDescription>
              </DialogHeader>
              <div className="rounded-[16px] overflow-hidden aspect-[16/9] my-2">
                <img
                  src={selected.coverImage}
                  alt={selected.title}
                  className="w-full h-full object-cover"
                />
              </div>
              <p className="text-[14px] leading-6 text-[#282828]">
                {selected.goal}
              </p>
              {selected.participantsText && (
                <p className="text-[14px] leading-6 text-[#575756]">
                  {selected.participantsText}
                </p>
              )}
              <div className="flex gap-3 pt-2">
                <a
                  href="/ideas/"
                  className="flex-1 inline-flex items-center justify-center h-10 rounded-[10px] bg-[#65aae0] hover:bg-[#3c8de2] text-white text-[14px] font-medium"
                >
                  Смотреть фото в галерее
                </a>
                <a
                  href="/votes/"
                  className="inline-flex items-center justify-center h-10 px-4 rounded-[10px] border border-[#dedede] text-[#282828] text-[14px]"
                >
                  К оценке идей
                </a>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
