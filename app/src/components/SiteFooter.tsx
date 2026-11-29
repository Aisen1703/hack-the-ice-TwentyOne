import React from "react";
import { GorodIdeyLogo, VkIcon } from "@/components/icons/CrowdIcons";

export function SiteFooter() {
  return (
    <footer className="w-full bg-[#fafafa] border-t border-[#dedede] p-8 max-[1150px]:p-6 max-[550px]:p-5">
      <div className="max-w-[1224px] mx-auto">
        <div className="flex flex-row justify-between items-start pb-6 max-[1150px]:pb-4 border-b border-[#dedede]">
          <a href="/" aria-label="Город идей" className="shrink-0 block mr-4 max-[550px]:mr-2">
            <GorodIdeyLogo
              color="#8a8a8a"
              className="w-[80px] h-[101.5px] max-[1150px]:w-[64px] max-[1150px]:h-[81px] max-[550px]:w-[40px] max-[550px]:h-[51px]"
            />
          </a>

          <nav
            aria-label="Навигация в подвале"
            className="flex flex-row gap-6 max-[1150px]:flex-col max-[1150px]:flex-wrap max-[1150px]:content-end max-[1150px]:gap-x-[72px] max-[1150px]:gap-y-4 max-[1150px]:w-full max-[1150px]:max-h-[170px] max-[550px]:max-h-none"
          >
            <div>
              <h2 className="text-[12px] font-semibold tracking-wide text-[#282828] uppercase m-0 leading-6 max-[1150px]:leading-5 max-[550px]:leading-6">
                <a
                  href="/propose/"
                  className="hover:text-[#65aae0] transition-colors block"
                >
                  ПРЕДЛОЖИТЬ ИДЕЮ
                </a>
              </h2>
            </div>
            <div>
              <h2 className="text-[12px] font-semibold tracking-wide text-[#282828] uppercase m-0 leading-6 max-[1150px]:leading-5 max-[550px]:leading-6">
                <a
                  href="/votes/"
                  className="hover:text-[#65aae0] transition-colors block"
                >
                  ОЦЕНИТЬ ИДЕЮ
                </a>
              </h2>
            </div>
            <div>
              <h2 className="text-[12px] font-semibold tracking-wide text-[#282828] uppercase m-0 leading-6 max-[1150px]:leading-5 max-[550px]:leading-6">
                <a
                  href="/specialprojects/"
                  className="hover:text-[#65aae0] transition-colors block"
                >
                  СПЕЦПРОЕКТЫ
                </a>
              </h2>
            </div>
            <div>
              <h2 className="text-[12px] font-semibold tracking-wide text-[#282828] uppercase mb-4 max-[1150px]:mb-0 m-0 leading-6 max-[1150px]:leading-5 max-[550px]:leading-6">
                О НАС
              </h2>
              <ul className="flex flex-col gap-3 max-[1150px]:gap-2 max-[1150px]:mt-3 text-[12px] text-[#8a8a8a] list-none p-0 m-0">
                <li>
                  <a href="/about/" className="hover:text-[#65aae0] transition-colors">
                    О платформе
                  </a>
                </li>
                <li>
                  <a href="/news/" className="hover:text-[#65aae0] transition-colors">
                    Новости
                  </a>
                </li>
                <li>
                  <a href="/video/" className="hover:text-[#65aae0] transition-colors">
                    Видео
                  </a>
                </li>
                <li>
                  <a href="/archive/" className="hover:text-[#65aae0] transition-colors">
                    Выполненные проекты
                  </a>
                </li>
                <li>
                  <a href="/ideas/" className="hover:text-[#65aae0] transition-colors">
                    Галерея реализованных идей
                  </a>
                </li>
              </ul>
            </div>
          </nav>
        </div>

        {/* Bottom legal & contacts row */}
        <div className="pt-6 max-[1150px]:pt-4 flex flex-row max-[550px]:block justify-between gap-6">
          <div className="text-[11px] leading-4 text-[#8a8a8a] max-[550px]:mb-4">
            <p className="m-0 mb-1 max-[550px]:mb-2">© Краудсорсинг-проекты Правительства Москвы, 2026</p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 max-w-[630px] max-[1024px]:max-w-[340px]">
              <a href="/about/" className="inline-flex items-center hover:text-[#65aae0]">
                Помощь
                <span className="inline-block w-px h-5 ml-3 bg-[#8a8a8a]" aria-hidden="true" />
              </a>
              <a href="/about/" className="inline-flex items-center hover:text-[#65aae0]">
                Пользовательское соглашение
                <span className="inline-block w-px h-5 ml-3 bg-[#8a8a8a]" aria-hidden="true" />
              </a>
              <a href="/about/" className="inline-flex items-center hover:text-[#65aae0]">
                Правила начисления баллов
                <span className="inline-block w-px h-5 ml-3 bg-[#8a8a8a]" aria-hidden="true" />
              </a>
              <a
                href="https://www.mos.ru/legal/rules/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center hover:text-[#65aae0]"
              >
                Соглашение о пользовании информационными системами и ресурсами города Москвы
                <span className="inline-block w-px h-5 ml-3 bg-[#8a8a8a]" aria-hidden="true" />
              </a>
              <a
                href="https://www.mos.ru/otvet-tehnologii/kak-vospolzovatsya-mos-ru-s-ispolzovaniem-shifrovaniya-gost/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center hover:text-[#65aae0]"
              >
                Инструкция использования ИСиР с использованием шифрования ГОСТ
                <span className="inline-block w-px h-5 ml-3 bg-[#8a8a8a]" aria-hidden="true" />
              </a>
              <a
                href="https://www.mos.ru/dit/documents/informatcionnaia-bezopasnost/view/274898220/"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#65aae0]"
              >
                Политика в отношении обработки персональных данных
              </a>
            </div>
            <div className="mt-2">Свидетельство на товарный знак от 02.08.2022 № 883832</div>
          </div>

          <div className="text-[11px] text-[#8a8a8a] shrink-0">
            <div className="mb-3">
              <div>Контакты пресс-службы (для обращений СМИ):</div>
              <a
                href="mailto:press@newtech.mos.ru"
                className="text-[12px] text-[#282828] hover:text-[#65aae0] font-medium"
              >
                press@newtech.mos.ru
              </a>
            </div>
            <div className="flex items-center gap-2.5">
              <span>Подписывайтесь на нас в</span>
              <a
                href="https://vk.com/crowdmos"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="ВКонтакте"
                className="inline-flex items-center justify-center w-7 h-7 rounded-[6px] bg-[#8a8a8a] hover:opacity-80 transition-opacity p-0.5"
              >
                <VkIcon className="w-6 h-6" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
