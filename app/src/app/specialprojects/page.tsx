"use client";

import React, { useRef, useState } from "react";
import { PageShell } from "@/components/PageShell";
import { SPECIAL_PROJECTS } from "@/lib/seed-data";
import { SpecialProjectItem } from "@/lib/types";
import {
  SliderArrowLeftIcon,
  SliderArrowRightIcon,
} from "@/components/icons/CrowdIcons";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ArrowRight, CheckCircle2, Sparkles } from "lucide-react";

const QUIZ_QUESTIONS = [
  {
    q: "Какая сфера появилась на платформе «Город идей» совсем недавно?",
    options: ["Трамваи", "Космонавтика", "Авиаперевозки"],
    correct: 0,
  },
  {
    q: "Сколько баллов можно получать ежемесячно за подтверждение реализованных идей?",
    options: ["До 200 баллов", "До 1000 баллов", "До 100 баллов"],
    correct: 1,
  },
];

export default function SpecialProjectsPage() {
  const featured = SPECIAL_PROJECTS[0];
  const others = SPECIAL_PROJECTS.slice(1);

  const carouselRef = useRef<HTMLDivElement>(null);
  const [selectedProject, setSelectedProject] =
    useState<SpecialProjectItem | null>(null);
  const [gameOpen, setGameOpen] = useState(false);
  const [quizStep, setQuizStep] = useState(0);
  const [score, setScore] = useState(0);

  function handleAnswer(idx: number) {
    if (idx === QUIZ_QUESTIONS[quizStep].correct) {
      setScore((s) => s + 1);
    }
    setQuizStep((step) => step + 1);
  }

  return (
    <PageShell>
      {/* Top Full-Bleed Special Project Banner */}
      <div className="relative w-full h-[560px] max-[834px]:h-[450px] max-[550px]:h-[340px] overflow-hidden bg-[#dceefa]">
        <img
          src="/images/hero-dream-city.jpg"
          alt="Город идей Мечты"
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-white/60 flex items-center justify-center px-6">
          <div className="w-full max-w-[1320px] flex justify-center">
            <div className="w-full max-w-[920px] rounded-[28px] bg-white/92 backdrop-blur-sm p-8 max-[550px]:p-5 shadow-[0_12px_40px_rgba(0,0,0,0.12)] flex flex-col sm:flex-row items-center justify-between gap-6">
              <div>
                <div className="text-[36px] max-[550px]:text-[28px] font-extrabold text-[#1473e6] leading-tight">
                  ГОРОД ИДЕЙ
                </div>
                <div className="text-[28px] max-[550px]:text-[22px] italic font-semibold text-[#65aae0] mb-4">
                  Мечты
                </div>
                <Button
                  type="button"
                  onClick={() => {
                    setQuizStep(0);
                    setScore(0);
                    setGameOpen(true);
                  }}
                  className="h-11 px-7 rounded-[12px] bg-[#ff840a] hover:bg-[#e67300] text-white font-semibold uppercase tracking-wide cursor-pointer"
                >
                  НАЧАТЬ ИГРУ
                </Button>
              </div>

              <div className="hidden sm:flex items-center gap-4">
                <div className="w-16 h-16 rounded-full bg-[#12cf90] text-white flex items-center justify-center shadow-lg">
                  <CheckCircle2 className="w-9 h-9" />
                </div>
                <div className="w-14 h-14 rounded-full bg-[#ff840a] text-white flex items-center justify-center text-[26px] font-bold shadow-lg">
                  ?
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main section with exact 0 36px (desktop/tablet) and 0 16px (phone) horizontal padding & 1320px column */}
      <section className="px-[36px] max-[550px]:px-[16px] mt-[77px] max-[1024px]:mt-[58px] mb-[143px] max-[1024px]:mb-[81px] max-[550px]:mb-[40px] text-black">
        <div className="max-w-[1320px] mx-auto">
          <h2 className="text-[48px] max-[550px]:text-[26px] leading-tight font-bold text-[#282828] mb-8">
            Специальные проекты
          </h2>

          {/* Featured Project 2-Col Block */}
          <div className="grid grid-cols-1 min-[551px]:grid-cols-2 gap-10 max-[834px]:gap-6 items-start">
            <div
              onClick={() => setSelectedProject(featured)}
              className="rounded-[24px] overflow-hidden aspect-[4/3.6] bg-[#eef7ff] shadow-[0_4px_20px_rgba(0,0,0,0.08)] cursor-pointer group"
            >
              <img
                src={featured.image}
                alt={featured.title}
                loading="eager"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
            </div>

            <div className="flex flex-col justify-between gap-8 min-w-0">
              <div>
                <h3 className="text-[32px] max-[834px]:text-[24px] max-[550px]:text-[20px] font-bold text-[#282828] mb-3">
                  {featured.title}
                </h3>
                <p className="text-[18px] max-[834px]:text-[14px] leading-7 text-[#282828] mb-6">
                  {featured.description}
                </p>
                <Button
                  type="button"
                  onClick={() => setSelectedProject(featured)}
                  className="h-12 px-8 rounded-[12px] bg-[#1473e6] hover:bg-[#0e5ec2] text-white text-[16px] font-medium cursor-pointer"
                >
                  <span>Перейти</span>
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </div>

              {/* Other Projects Horizontal Carousel */}
              <div>
                <h3 className="text-[22px] max-[550px]:text-[18px] font-semibold text-black mb-4">
                  Другие проекты:
                </h3>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() =>
                      carouselRef.current?.scrollBy({ left: -300, behavior: "smooth" })
                    }
                    aria-label="Предыдущие проекты"
                    className="absolute -left-4 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white shadow-md flex items-center justify-center text-[#282828] hover:text-[#65aae0] cursor-pointer"
                  >
                    <SliderArrowLeftIcon className="w-5 h-5" />
                  </button>

                  <div
                    ref={carouselRef}
                    className="flex gap-4 overflow-x-auto no-scrollbar scroll-smooth"
                  >
                    {[...others, ...others.slice(0, 4)].map((proj, idx) => (
                      <div
                        key={`${proj.id}-${idx}`}
                        onClick={() => setSelectedProject(proj)}
                        className={`relative w-[290px] min-w-[290px] max-[550px]:w-[250px] max-[550px]:min-w-[250px] h-[185px] rounded-[20px] overflow-hidden cursor-pointer group shrink-0 ${
                          idx === 10 ? "max-[550px]:hidden" : ""
                        }`}
                      >
                        <img
                          src={proj.image}
                          alt={proj.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-4 flex flex-col justify-end text-white">
                          <h3 className="text-[16px] font-semibold leading-tight mb-1 text-white">
                            {proj.title}
                          </h3>
                          <p className="text-[12px] text-white/85 line-clamp-2 m-0">
                            {proj.description}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      carouselRef.current?.scrollBy({ left: 300, behavior: "smooth" })
                    }
                    aria-label="Следующие проекты"
                    className="absolute -right-4 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white shadow-md flex items-center justify-center text-[#282828] hover:text-[#65aae0] cursor-pointer"
                  >
                    <SliderArrowRightIcon className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Special Project Detail Dialog */}
      <Dialog
        open={Boolean(selectedProject)}
        onOpenChange={(open) => !open && setSelectedProject(null)}
      >
        <DialogContent className="sm:max-w-[540px] rounded-[24px] p-6 bg-white">
          {selectedProject && (
            <>
              <DialogHeader>
                <div className="text-[12px] font-semibold uppercase text-[#65aae0] mb-1">
                  {selectedProject.subtitle}
                </div>
                <DialogTitle className="text-[22px] font-bold text-[#282828]">
                  {selectedProject.title}
                </DialogTitle>
                <DialogDescription className="text-[14px] text-[#575756]">
                  {selectedProject.description}
                </DialogDescription>
              </DialogHeader>
              <div className="rounded-[16px] overflow-hidden aspect-[16/10] my-2">
                <img
                  src={selectedProject.image}
                  alt={selectedProject.title}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="grid grid-cols-2 gap-3 text-[13px] mb-2">
                <div className="p-3 rounded-[12px] bg-[#f7f7f7]">
                  <div className="text-[#8a8a8a]">Участников</div>
                  <div className="text-[16px] font-semibold text-[#282828]">
                    {selectedProject.participants}
                  </div>
                </div>
                <div className="p-3 rounded-[12px] bg-[#f7f7f7]">
                  <div className="text-[#8a8a8a]">Формат</div>
                  <div className="text-[16px] font-semibold text-[#1473e6]">
                    {selectedProject.ideasCount}
                  </div>
                </div>
              </div>
              <div className="flex gap-3">
                <a
                  href="/propose/"
                  className="flex-1 inline-flex items-center justify-center h-11 rounded-[12px] bg-[#65aae0] hover:bg-[#3c8de2] text-white text-[14px] font-medium uppercase"
                >
                  Предложить идею
                </a>
                <a
                  href="/archive/"
                  className="inline-flex items-center justify-center h-11 px-5 rounded-[12px] border border-[#dedede] text-[#282828] text-[14px] font-medium"
                >
                  Все отчеты
                </a>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Interactive Mini-Game Modal */}
      <Dialog open={gameOpen} onOpenChange={setGameOpen}>
        <DialogContent className="sm:max-w-[460px] rounded-[24px] p-6 bg-white">
          <DialogHeader>
            <DialogTitle className="text-[20px] font-bold text-[#1473e6] flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#ff840a]" />
              <span>Город идей Мечты — Викторина</span>
            </DialogTitle>
            <DialogDescription className="text-[14px] text-[#8a8a8a]">
              Ответьте на вопросы о платформе и проверьте свои знания
            </DialogDescription>
          </DialogHeader>

          {quizStep < QUIZ_QUESTIONS.length ? (
            <div className="flex flex-col gap-3 mt-2">
              <div className="text-[12px] font-medium text-[#65aae0] uppercase">
                Вопрос {quizStep + 1} из {QUIZ_QUESTIONS.length}
              </div>
              <div className="text-[16px] font-semibold text-[#282828]">
                {QUIZ_QUESTIONS[quizStep].q}
              </div>
              <div className="flex flex-col gap-2 mt-1">
                {QUIZ_QUESTIONS[quizStep].options.map((opt, idx) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handleAnswer(idx)}
                    className="w-full text-left px-4 py-3 rounded-[12px] border border-[#dedede] hover:border-[#65aae0] hover:bg-[#eefbff] text-[14px] font-medium text-[#282828] transition-colors cursor-pointer"
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="text-center py-4 flex flex-col items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-[#12cf90]/15 text-[#12cf90] flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div className="text-[18px] font-semibold text-[#282828]">
                Результат: {score} из {QUIZ_QUESTIONS.length}!
              </div>
              <p className="text-[14px] text-[#8a8a8a]">
                Вы отлично знаете возможности платформы «Город идей».
              </p>
              <Button
                type="button"
                onClick={() => setGameOpen(false)}
                className="h-10 px-6 rounded-[10px] bg-[#65aae0] text-white"
              >
                Закрыть
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
