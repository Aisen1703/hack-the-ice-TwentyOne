"use client";

import React, { useState } from "react";
import { MAP_CLUSTERS } from "@/lib/seed-data";
import { MapClusterItem } from "@/lib/types";
import { MapLocationIcon } from "@/components/icons/CrowdIcons";
import { Minus, Plus, X } from "lucide-react";

export function MoscowResultsMap() {
  const [zoom, setZoom] = useState(1);
  const [selected, setSelected] = useState<MapClusterItem | null>(null);

  return (
    <div className="relative w-full h-[680px] max-[834px]:h-[620px] max-[550px]:h-[440px] rounded-[24px] overflow-hidden border border-[#dedede]/70 bg-[#eef4fb]">
      {/* Stylized Moscow Vector Map Canvas */}
      <div
        className="w-full h-full transition-transform duration-300 ease-out origin-center relative"
        style={{ transform: `scale(${zoom})` }}
      >
        <svg
          viewBox="0 0 1200 680"
          className="w-full h-full object-cover select-none"
          aria-label="Карта результатов платформы Город идей по округам Москвы"
        >
          <rect width="1200" height="680" fill="#eef4fb" />

          <path d="M90 120 Q160 80 220 140 T180 230 Q110 210 90 120Z" fill="#d9eedf" />
          <path d="M680 60 Q790 40 840 120 T750 200 Q650 150 680 60Z" fill="#d9eedf" />
          <path d="M880 180 Q980 160 1050 240 T950 320 Q850 270 880 180Z" fill="#d9eedf" />
          <path d="M210 420 Q320 390 370 470 T280 580 Q180 520 210 420Z" fill="#d9eedf" />
          <path d="M620 470 Q720 440 770 520 T670 610 Q590 560 620 470Z" fill="#d9eedf" />

          <path
            d="M0 175 C160 195, 220 280, 320 290 C420 300, 490 260, 560 300 C630 340, 620 420, 720 430 C820 440, 920 490, 1080 595 L1200 640"
            fill="none"
            stroke="#c5def6"
            strokeWidth="22"
            strokeLinecap="round"
          />

          <ellipse cx="600" cy="330" rx="450" ry="285" fill="none" stroke="#ffffff" strokeWidth="7" />
          <ellipse cx="600" cy="330" rx="285" ry="185" fill="none" stroke="#ffffff" strokeWidth="5" />
          <ellipse cx="600" cy="330" rx="145" ry="95" fill="none" stroke="#ffffff" strokeWidth="4" />
          <line x1="600" y1="0" x2="600" y2="680" stroke="#ffffff" strokeWidth="5" />
          <line x1="0" y1="330" x2="1200" y2="330" stroke="#ffffff" strokeWidth="5" />
          <line x1="160" y1="30" x2="1040" y2="640" stroke="#ffffff" strokeWidth="4" />
          <line x1="1040" y1="30" x2="160" y2="640" stroke="#ffffff" strokeWidth="4" />

          <g fill="#758ca6" fontSize="14" fontFamily="Arial, sans-serif" fontWeight="500">
            <text x="165" y="145">Химки</text>
            <text x="415" y="100">Долгопрудный</text>
            <text x="770" y="95">Мытищи</text>
            <text x="95" y="225">Красногорск</text>
            <text x="275" y="205">Тушино</text>
            <text x="430" y="185">Коптево</text>
            <text x="640" y="170">Бабушкинский</text>
            <text x="860" y="205">Богородское</text>
            <text x="295" y="285">Щукино</text>
            <text x="470" y="265">Аэропорт</text>
            <text x="725" y="260">Сокольники</text>
            <text x="960" y="285">Измайлово</text>
            <text x="150" y="370">Крылатское</text>
            <text x="385" y="355">Пресненский</text>
            <text x="530" y="340" fontSize="22" fontWeight="700" fill="#5e7694">Москва</text>
            <text x="750" y="350">Лефортово</text>
            <text x="975" y="365">Перово</text>
            <text x="245" y="455">Очаково</text>
            <text x="455" y="445">Раменки</text>
            <text x="690" y="445">Текстильщики</text>
            <text x="935" y="465">Выхино</text>
            <text x="295" y="555">Теплый Стан</text>
            <text x="540" y="550">Чертаново</text>
            <text x="780" y="560">Марьино</text>
            <text x="1030" y="555">Котельники</text>
          </g>
        </svg>

        {MAP_CLUSTERS.map((cluster) => {
          const isLarge = cluster.count >= 1000;
          const isSelected = selected?.id === cluster.id;
          return (
            <button
              key={cluster.id}
              type="button"
              onClick={() => setSelected(cluster)}
              style={{
                left: `${cluster.xPercent}%`,
                top: `${cluster.yPercent}%`,
              }}
              aria-label={`Округ ${cluster.district}: ${cluster.count} идей`}
              className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full flex items-center justify-center text-white font-semibold shadow-md transition-transform hover:scale-110 cursor-pointer ${
                isLarge
                  ? "w-14 h-14 text-[15px]"
                  : cluster.count >= 300
                  ? "w-12 h-12 text-[14px]"
                  : "w-10 h-10 text-[13px]"
              } ${
                isSelected
                  ? "bg-[#1473e6] ring-4 ring-white"
                  : "bg-[#65aae0]/95 ring-4 ring-[#65aae0]/35"
              }`}
            >
              {cluster.count}
            </button>
          );
        })}
      </div>

      {/* Map Controls (Locate, +, -) */}
      <div className="absolute right-4 top-1/2 -translate-y-1/2 flex flex-col gap-2 z-10">
        <button
          type="button"
          onClick={() => {
            setZoom(1);
            setSelected(null);
          }}
          aria-label="Сбросить масштаб карты"
          className="w-9 h-9 rounded-[8px] bg-white shadow-md flex items-center justify-center text-[#282828] hover:text-[#65aae0] cursor-pointer"
        >
          <MapLocationIcon className="w-4 h-4" />
        </button>
        <div className="flex flex-col rounded-[8px] bg-white shadow-md overflow-hidden">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.45, +(z + 0.15).toFixed(2)))}
            aria-label="Приблизить карту"
            className="w-9 h-9 flex items-center justify-center text-[#282828] hover:bg-[#f7f7f7] border-b border-[#efefef] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.85, +(z - 0.15).toFixed(2)))}
            aria-label="Отдалить карту"
            className="w-9 h-9 flex items-center justify-center text-[#282828] hover:bg-[#f7f7f7] cursor-pointer"
          >
            <Minus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Selected Cluster Info Card */}
      {selected && (
        <div className="absolute left-4 bottom-4 z-10 w-[calc(100%-32px)] max-w-[340px] rounded-[16px] bg-white p-4 shadow-[0_8px_24px_rgba(0,0,0,0.12)] border border-[#efefef]">
          <div className="flex items-start justify-between gap-2 mb-2">
            <div>
              <div className="text-[12px] font-medium text-[#65aae0] uppercase">
                Статистика округа
              </div>
              <div className="text-[18px] font-semibold text-[#282828]">
                {selected.district}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              aria-label="Закрыть карточку округа"
              className="p-1 text-[#8a8a8a] hover:text-[#282828] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 text-[13px] mb-3">
            <div className="p-2 rounded-[8px] bg-[#f7f7f7]">
              <div className="text-[#8a8a8a]">Реализовано</div>
              <div className="text-[16px] font-semibold text-[#12cf90]">
                {selected.implemented}
              </div>
            </div>
            <div className="p-2 rounded-[8px] bg-[#f7f7f7]">
              <div className="text-[#8a8a8a]">На голосовании</div>
              <div className="text-[16px] font-semibold text-[#65aae0]">
                {selected.voting}
              </div>
            </div>
          </div>
          <div className="text-[13px] text-[#575756] mb-3">
            Популярное направление: {selected.topIdea}
          </div>
          <a
            href={`/votes/?district=${encodeURIComponent(selected.district.split(" ")[0])}`}
            className="inline-flex items-center justify-center w-full h-9 rounded-[8px] bg-[#65aae0] hover:bg-[#3c8de2] text-white text-[13px] font-medium uppercase"
          >
            Перейти к идеям округа
          </a>
        </div>
      )}
    </div>
  );
}
