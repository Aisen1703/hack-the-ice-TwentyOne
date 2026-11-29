"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PageShell } from "@/components/PageShell";
import { IdeaVoteCard } from "@/components/IdeaVoteCard";
import { IdeaDetailDialog } from "@/components/IdeaDetailDialog";
import { DISTRICTS, INITIAL_IDEAS, SPHERES } from "@/lib/seed-data";
import { addIdeaComment, getIdeas, voteIdea } from "@/lib/api";
import { IdeaItem, VoteChoice } from "@/lib/types";
import { Checkbox } from "@/components/ui/checkbox";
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

const VOTES_PRIORITY_ORDER = [
  "idea-4",
  "idea-5",
  "idea-6",
  "idea-7",
  "idea-8",
  "idea-9",
  "idea-1",
  "idea-2",
  "idea-3",
];

function VotesContent() {
  const searchParams = useSearchParams();
  const [allIdeas, setAllIdeas] = useState<IdeaItem[]>(INITIAL_IDEAS);

  const [onlyVoting, setOnlyVoting] = useState(false);
  const [unvotedOnly, setUnvotedOnly] = useState(false);
  const [mineOnly, setMineOnly] = useState(false);
  const [implementedOnly, setImplementedOnly] = useState(false);

  const [sphereSlug, setSphereSlug] = useState("all");
  const [theme, setTheme] = useState("all");
  const [district, setDistrict] = useState("all");
  const [visibleCount, setVisibleCount] = useState(6);

  const [selectedIdea, setSelectedIdea] = useState<IdeaItem | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);

  useEffect(() => {
    const loaded = getIdeas();
    setAllIdeas(loaded);

    const qDistrict = searchParams.get("district");
    const qMine = searchParams.get("mine");
    const qIdea = searchParams.get("idea");

    if (qDistrict && DISTRICTS.includes(qDistrict)) {
      setDistrict(qDistrict);
    }
    if (qMine === "true") {
      setMineOnly(true);
    }
    if (qIdea) {
      const target = loaded.find((i) => i.id === qIdea);
      if (target) setSelectedIdea(target);
    }
  }, [searchParams]);

  const availableThemes = useMemo(() => {
    if (sphereSlug === "all") {
      return Array.from(new Set(SPHERES.flatMap((s) => s.themes)));
    }
    return SPHERES.find((s) => s.slug === sphereSlug)?.themes ?? [];
  }, [sphereSlug]);

  const filteredIdeas = useMemo(() => {
    const ordered = [...allIdeas].sort((a, b) => {
      if (a.isMine && !b.isMine) return -1;
      if (!a.isMine && b.isMine) return 1;
      const ia = VOTES_PRIORITY_ORDER.indexOf(a.id);
      const ib = VOTES_PRIORITY_ORDER.indexOf(b.id);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return 0;
    });

    return ordered.filter((item) => {
      if (onlyVoting && item.status !== "voting") return false;
      if (unvotedOnly && item.userVote !== null) return false;
      if (mineOnly && !item.isMine) return false;
      if (implementedOnly && item.status !== "implemented") return false;
      if (sphereSlug !== "all" && item.sphereSlug !== sphereSlug) return false;
      if (theme !== "all" && item.theme !== theme) return false;
      if (district !== "all" && item.district !== district) return false;
      return true;
    });
  }, [
    allIdeas,
    onlyVoting,
    unvotedOnly,
    mineOnly,
    implementedOnly,
    sphereSlug,
    theme,
    district,
  ]);

  function handleVote(id: string, choice: Exclude<VoteChoice, null>) {
    const next = voteIdea(id, choice);
    setAllIdeas(next);
    if (selectedIdea && selectedIdea.id === id) {
      setSelectedIdea(next.find((i) => i.id === id) ?? null);
    }
  }

  function handleAddComment(id: string, author: string, text: string) {
    const updated = addIdeaComment(id, author, text);
    const next = getIdeas();
    setAllIdeas(next);
    if (updated) setSelectedIdea(updated);
  }

  function handleResetFilters() {
    setOnlyVoting(false);
    setUnvotedOnly(false);
    setMineOnly(false);
    setImplementedOnly(false);
    setSphereSlug("all");
    setTheme("all");
    setDistrict("all");
  }

  const hasFilters =
    onlyVoting ||
    unvotedOnly ||
    mineOnly ||
    implementedOnly ||
    sphereSlug !== "all" ||
    theme !== "all" ||
    district !== "all";

  return (
    <div className="max-w-[1272px] mx-auto px-6 max-[550px]:px-5 pt-8 pb-16">
      <div className="text-[60px] leading-[72px] max-[768px]:text-[50px] max-[768px]:leading-[60px] max-[500px]:text-[40px] max-[500px]:leading-[44px] font-bold text-[#282828] tracking-[-0.5px]">
        Оценить идею
      </div>

      <div className="text-[18px] max-[834px]:text-[16px] leading-7 text-[#282828] mt-5 max-w-[1160px]">
        Внесите свой вклад в развитие жизни города и оцените идеи! Те идеи, которые будут
        поддержаны большинством жителей, будут реализованы. Голосуйте за идеи
        публикуемые в течение месяца и получайте баллы! Баллы начисляются в соответствии с{" "}
        <button
          type="button"
          onClick={() => setRulesOpen(true)}
          className="text-[#65aae0] hover:underline cursor-pointer"
        >
          правилами начисления баллов
        </button>
        .
      </div>

      <section className="mt-8">
        {/* Checkboxes filter row */}
        <div className="hidden min-[551px]:grid grid-cols-4 w-fit ml-auto items-center gap-5 mb-4">
          <label className="inline-flex items-center gap-2 cursor-pointer text-[14px] text-[#65aae0]">
            <Checkbox
              checked={onlyVoting}
              onCheckedChange={(v) => setOnlyVoting(Boolean(v))}
            />
            <span>Идет голосование</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer text-[14px] text-[#65aae0]">
            <Checkbox
              checked={unvotedOnly}
              onCheckedChange={(v) => setUnvotedOnly(Boolean(v))}
            />
            <span>Неоцененные</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer text-[14px] text-[#65aae0]">
            <Checkbox
              checked={mineOnly}
              onCheckedChange={(v) => setMineOnly(Boolean(v))}
            />
            <span>Мои идеи</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer text-[14px] text-[#65aae0]">
            <Checkbox
              checked={implementedOnly}
              onCheckedChange={(v) => setImplementedOnly(Boolean(v))}
            />
            <span>Реализовано</span>
          </label>
        </div>

        {/* 3 Dropdown filters */}
        <div className="grid grid-cols-1 min-[551px]:grid-cols-3 gap-4 mb-8">
          <div>
            <Select
              name="Выберите сферу"
              value={sphereSlug}
              onValueChange={(val) => {
                setSphereSlug(val ?? "all");
                setTheme("all");
              }}
            >
              <SelectTrigger
                aria-label="Выберите сферу"
                className="w-full h-[54px] rounded-[16px] border-[#dedede] text-[15px] px-4 bg-white"
              >
                <SelectValue placeholder="Выберите сферу">
                  {sphereSlug === "all"
                    ? "Выберите сферу"
                    : SPHERES.find((s) => s.slug === sphereSlug)?.name}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Все сферы</SelectItem>
                {SPHERES.map((s) => (
                  <SelectItem key={s.slug} value={s.slug}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Select
              name="Выберите тему"
              value={theme}
              onValueChange={(val) => setTheme(val ?? "all")}
            >
              <SelectTrigger
                aria-label="Выберите тему"
                className="w-full h-[54px] rounded-[16px] border-[#dedede] text-[15px] px-4 bg-white"
              >
                <SelectValue placeholder="Выберите тему">
                  {theme === "all" ? "Выберите тему" : theme}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Все темы</SelectItem>
                {availableThemes.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Select
              name="Выберите округ"
              value={district}
              onValueChange={(val) => setDistrict(val ?? "all")}
            >
              <SelectTrigger
                aria-label="Выберите округ"
                className="w-full h-[54px] rounded-[16px] border-[#dedede] text-[15px] px-4 bg-white"
              >
                <SelectValue placeholder="Выберите округ">
                  {district === "all" ? "Выберите округ" : district}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Все округа</SelectItem>
                {DISTRICTS.map((d) => (
                  <SelectItem key={d} value={d}>
                    {d}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Mobile checkboxes */}
        <div className="grid grid-cols-2 min-[551px]:hidden gap-2.5 mb-5">
          {[
            { label: "Идет голосование", val: onlyVoting, set: setOnlyVoting },
            { label: "Неоцененные", val: unvotedOnly, set: setUnvotedOnly },
            { label: "Мои идеи", val: mineOnly, set: setMineOnly },
            { label: "Реализовано", val: implementedOnly, set: setImplementedOnly },
          ].map((f) => (
            <button
              key={f.label}
              type="button"
              onClick={() => f.set(!f.val)}
              className={`px-3 py-1.5 rounded-full text-[12px] border cursor-pointer ${
                f.val
                  ? "bg-[#65aae0] border-[#65aae0] text-white"
                  : "bg-white border-[#dedede] text-[#575756]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {hasFilters && (
          <div className="flex items-center justify-between mb-4 text-[14px] text-[#8a8a8a]">
            <span>Найдено идей: {filteredIdeas.length}</span>
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-[#65aae0] hover:underline cursor-pointer"
            >
              Сбросить фильтры
            </button>
          </div>
        )}

        {/* Ideas list */}
        {filteredIdeas.length === 0 ? (
          <div className="py-14 text-center rounded-[24px] bg-[#f7f7f7] border border-[#efefef]">
            <div className="text-[18px] font-medium text-[#282828] mb-2">
              По выбранным фильтрам идей не найдено
            </div>
            <div className="text-[14px] text-[#8a8a8a] mb-4">
              Попробуйте изменить параметры поиска или сбросить фильтры
            </div>
            <Button
              type="button"
              onClick={handleResetFilters}
              className="rounded-[10px] bg-[#65aae0] hover:bg-[#3c8de2] text-white cursor-pointer"
            >
              Показать все идеи
            </Button>
          </div>
        ) : (
          <div className="flex flex-col">
            {filteredIdeas.slice(0, visibleCount).map((idea) => (
              <IdeaVoteCard
                key={idea.id}
                idea={idea}
                onVote={handleVote}
                onOpenDetail={setSelectedIdea}
                denseText
              />
            ))}
          </div>
        )}

        {filteredIdeas.length > visibleCount && (
          <div className="flex justify-center mt-8">
            <Button
              type="button"
              onClick={() => setVisibleCount((prev) => prev + 6)}
              className="h-11 px-8 max-[550px]:w-full rounded-[8px] bg-[#65aae0] hover:bg-[#3c8de2] text-white text-[14px] font-medium uppercase tracking-wide cursor-pointer"
            >
              ЗАГРУЗИТЬ ЕЩЁ
            </Button>
          </div>
        )}
      </section>

      <IdeaDetailDialog
        idea={selectedIdea}
        open={Boolean(selectedIdea)}
        onOpenChange={(open) => !open && setSelectedIdea(null)}
        onVote={handleVote}
        onAddComment={handleAddComment}
      />

      <Dialog open={rulesOpen} onOpenChange={setRulesOpen}>
        <DialogContent className="sm:max-w-[500px] rounded-[24px] p-6 bg-white">
          <DialogHeader>
            <DialogTitle className="text-[20px] font-semibold text-[#282828]">
              Правила начисления баллов
            </DialogTitle>
            <DialogDescription className="text-[14px] text-[#8a8a8a]">
              Как начисляются городские баллы на платформе «Город идей»
            </DialogDescription>
          </DialogHeader>
          <ul className="flex flex-col gap-2.5 text-[14px] leading-6 text-[#282828] list-disc pl-5">
            <li>За оценку идей в разделе «Оценить идею» участник получает баллы активности.</li>
            <li>За подтверждение реализованной идеи фотографией начисляется до 1000 баллов в месяц.</li>
            <li>Накопленные баллы можно использовать в сервисе «Миллион призов».</li>
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function VotesPage() {
  return (
    <PageShell>
      <Suspense fallback={<div className="max-w-[1272px] mx-auto px-6 py-12">Загрузка...</div>}>
        <VotesContent />
      </Suspense>
    </PageShell>
  );
}
