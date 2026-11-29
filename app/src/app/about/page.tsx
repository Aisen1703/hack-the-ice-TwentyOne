"use client";

import React, { useState } from "react";
import { PageShell } from "@/components/PageShell";
import { loginDemoUser } from "@/lib/api";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CheckCircle2 } from "lucide-react";

export default function AboutPage() {
  const [regOpen, setRegOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [registered, setRegistered] = useState(false);

  function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim()) return;
    loginDemoUser(fullName.trim());
    setRegistered(true);
  }

  return (
    <PageShell>
      <section className="w-full flex justify-center">
        <div className="max-w-[1272px] w-full px-6 max-[550px]:px-5 pt-10 pb-0">
          {/* Top heading + intro */}
          <div className="pb-8">
            <div className="text-[60px] leading-[72px] max-[768px]:text-[48px] max-[500px]:text-[36px] font-bold text-[#282828] mb-4">
              О нас
            </div>
            <p className="text-[20px] max-[834px]:text-[18px] max-[550px]:text-[16px] leading-8 text-[#282828] max-w-[1140px]">
              «Город идей» — платформа Правительства Москвы, которая дает возможность жителям
              предлагать идеи по развитию разных сфер города: экологии, транспорта,
              благоустройства, здравоохранения, культуры, спорта и др. Отобранные
              экспертами идеи гарантированно реализуются.
            </p>

            <div className="text-[48px] leading-[48px] max-[834px]:text-[28px] max-[834px]:leading-[28px] font-bold text-[#282828] mt-9 max-[834px]:mt-6">
              Как стать участником
            </div>
          </div>

          {/* Full-bleed beige registration strip (ordered text-first on mobile) */}
          <div className="relative bg-[#f6f3f1] -mx-[50vw] left-1/2 right-1/2 w-screen py-9 max-[1024px]:py-6 max-[550px]:py-5 mt-6 max-[1024px]:mt-4">
            <div className="max-w-[1272px] mx-auto px-6 max-[550px]:px-5 grid grid-cols-1 min-[551px]:grid-cols-2 items-center gap-8">
              <div className="order-2 min-[551px]:order-1 text-center">
                <img
                  src="/images/about-register.jpg"
                  alt="Регистрация аккаунта городидей"
                  loading="eager"
                  className="w-full max-w-[392px] mx-auto rounded-[20px] object-contain"
                />
                <span className="sr-only">городидей</span>
              </div>

              <div className="order-1 min-[551px]:order-2">
                <div className="text-[32px] max-[834px]:text-[26px] max-[550px]:text-[22px] font-bold text-[#282828] mb-4">
                  Зарегистрируйте аккаунт
                </div>
                <div className="text-[18px] max-[550px]:text-[15px] leading-7 text-[#282828] mb-3">
                  Укажите настоящие фамилию, имя, отчество и ваш номер телефона, на который
                  будет направлено СМС-сообщение с кодом подтверждения.
                </div>
                <div className="text-[18px] max-[550px]:text-[15px] leading-7 italic text-[#282828] mb-4">
                  При регистрации укажите дополнительные данные, необходимые для участия в
                  проектах в форме регистрации.
                </div>
                <Button
                  type="button"
                  onClick={() => {
                    setRegistered(false);
                    setRegOpen(true);
                  }}
                  className="h-12 px-8 rounded-[8px] bg-[#0052CC] hover:bg-[#0043A8] text-white text-[14px] font-medium uppercase tracking-wide mt-2 cursor-pointer"
                >
                  РЕГИСТРАЦИЯ
                </Button>
              </div>
            </div>
          </div>

          {/* Download app row */}
          <div className="py-12 max-[834px]:py-8">
            <div className="text-[48px] leading-[48px] max-[834px]:text-[28px] max-[834px]:leading-[28px] font-bold text-[#282828] mb-4">
              Скачайте приложение
            </div>
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
              <div className="text-[18px] max-[550px]:text-[16px] leading-7 text-[#282828]">
                <div>
                  <strong>Установите приложение «Активный гражданин»</strong> на свой
                  мобильный телефон.
                </div>
                <div>
                  <strong>Перейдите в раздел «Город идей»</strong> и внесите необходимые для
                  участия данные.
                </div>
              </div>

              <a
                href="https://apps.apple.com/ru/app/id873648765"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-3 px-4 py-2 rounded-[10px] bg-black text-white hover:opacity-90 transition-opacity shrink-0"
              >
                <svg viewBox="0 0 24 24" className="w-6 h-6 fill-current" aria-hidden="true">
                  <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.96 6.32c.68-.83 1.14-1.98 1.01-3.13-.98.04-2.17.65-2.87 1.48-.62.72-1.17 1.89-1.02 3.02 1.1.08 2.2-.54 2.88-1.37Z" />
                </svg>
                <div className="leading-tight">
                  <div className="text-[10px] opacity-85">Загрузите в</div>
                  <div className="text-[15px] font-semibold">App Store</div>
                </div>
              </a>
            </div>
          </div>

          {/* Blue mos.ru CTA Strip */}
          <div className="relative bg-[#0052CC] -mx-[50vw] left-1/2 right-1/2 w-screen py-10">
            <div className="max-w-[1272px] mx-auto px-6 max-[550px]:px-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="text-[28px] max-[834px]:text-[24px] max-[550px]:text-[20px] font-bold text-white leading-tight max-w-[680px]">
                Если у вас есть учетная запись на mos.ru, просто авторизируйтесь
              </div>
              <Button
                type="button"
                onClick={() => {
                  loginDemoUser("Участник mos.ru");
                  setRegistered(true);
                  setRegOpen(true);
                }}
                className="h-12 px-8 rounded-[6px] bg-[#c22222] hover:bg-[#a61b1b] text-white text-[14px] font-semibold uppercase tracking-wide shrink-0 cursor-pointer"
              >
                ВОЙТИ ЧЕРЕЗ MOS.RU
              </Button>
            </div>
          </div>

          {/* Bottom text */}
          <div className="py-12">
            <div className="text-[18px] max-[550px]:text-[15px] leading-7 text-[#282828] max-w-[1120px]">
              Одной учетной записи на mos.ru достаточно, чтобы пользоваться городскими
              сервисами и приложениями — «Активный гражданин», «Наш город», «Электронный
              дом», «Моя Москва», «Помощник Москвы», «Электронный дневник» и другими. Вы
              также получите быстрый доступ ко всем госуслугам Москвы, подтвердив свою
              учетную запись.
            </div>
          </div>

          {/* Light blue rules strip */}
          <div className="relative bg-[#eefbff] -mx-[50vw] left-1/2 right-1/2 w-screen py-4">
            <div className="max-w-[1272px] mx-auto px-6 max-[550px]:px-5">
              <a
                href="/votes/"
                className="text-[14px] text-[#0052CC] hover:underline font-medium"
              >
                Правила начисления баллов
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Registration Modal */}
      <Dialog open={regOpen} onOpenChange={setRegOpen}>
        <DialogContent className="sm:max-w-[440px] rounded-[24px] p-6 bg-white">
          <DialogHeader>
            <DialogTitle className="text-[20px] font-semibold text-[#282828]">
              {registered ? "Вы успешно авторизованы!" : "Регистрация участника"}
            </DialogTitle>
            <DialogDescription className="text-[14px] text-[#8a8a8a]">
              {registered
                ? "Теперь вы можете предлагать идеи, голосовать и комментировать."
                : "Заполните данные для создания профиля участника платформы"}
            </DialogDescription>
          </DialogHeader>

          {registered ? (
            <div className="flex flex-col items-center text-center gap-4 py-4">
              <CheckCircle2 className="w-12 h-12 text-[#059669]" />
              <div className="flex gap-3 w-full">
                <a
                  href="/propose/"
                  className="flex-1 inline-flex items-center justify-center h-10 rounded-[10px] bg-[#0052CC] text-white text-[14px] font-medium"
                >
                  Предложить идею
                </a>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setRegOpen(false)}
                  className="h-10 rounded-[10px]"
                >
                  Закрыть
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleRegister} className="flex flex-col gap-3 mt-1">
              <div className="flex flex-col gap-1">
                <label className="text-[13px] font-medium text-[#282828]">ФИО</label>
                <Input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Иванов Иван Иванович"
                  className="h-11 rounded-[10px]"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[13px] font-medium text-[#282828]">
                  Номер телефона
                </label>
                <Input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+7 (999) 000-00-00"
                  className="h-11 rounded-[10px]"
                />
              </div>
              <Button
                type="submit"
                className="h-11 rounded-[10px] bg-[#0052CC] hover:bg-[#0043A8] text-white uppercase font-medium mt-2"
              >
                Зарегистрироваться
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
