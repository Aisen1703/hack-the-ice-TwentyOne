"use client";

import React, { useEffect, useState } from "react";
import { acceptCookies, getCookieAccepted } from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { MessageCircle, Send } from "lucide-react";

export function FloatingWidgets() {
  const [cookieVisible, setCookieVisible] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [topic, setTopic] = useState("Общие вопросы");
  const [sent, setSent] = useState(false);

  useEffect(() => {
    setCookieVisible(!getCookieAccepted());
  }, []);

  function handleAcceptCookie() {
    acceptCookies();
    setCookieVisible(false);
  }

  function handleSendQuestion(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    setSent(true);
    setTimeout(() => {
      setQuestion("");
    }, 300);
  }

  return (
    <>
      {/* Cookie consent pill matching screenshot */}
      {cookieVisible && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-48px)] max-[550px]:w-[calc(100%-40px)] max-w-[1224px] rounded-[24px] bg-[#f5f6f7] p-8 max-[834px]:p-6 max-[550px]:p-5 shadow-[0_8px_24px_rgba(0,0,0,0.12)] flex flex-col min-[551px]:flex-row items-stretch min-[551px]:items-center justify-between gap-5 min-[835px]:gap-8">
          <div className="text-[14px] leading-5 text-[#282828] m-0">
            Продолжая пользоваться платформой «Город идей», вы соглашаетесь на обработку
            файлов cookie с использованием метрических программ. Это поможет сделать
            платформу еще более удобной и полезной для миллионов пользователей.{" "}
            <a href="/about/" className="text-[#0052CC] hover:underline">
              Подробнее
            </a>
          </div>
          <Button
            type="button"
            onClick={handleAcceptCookie}
            className="h-[60px] w-[172px] max-[834px]:h-12 max-[550px]:w-full max-[550px]:h-11 rounded-[16px] max-[834px]:rounded-[8px] bg-[#0052CC] hover:bg-[#0043A8] text-white font-bold text-[20px] max-[834px]:text-[14px] uppercase tracking-wide shrink-0 cursor-pointer"
          >
            ПРИНЯТЬ
          </Button>
        </div>
      )}

      {/* Floating chat widget button */}
      <button
        type="button"
        onClick={() => {
          setSent(false);
          setChatOpen(true);
        }}
        aria-label="Задать вопрос"
        className="fixed bottom-6 right-5 z-40 w-14 h-14 rounded-full bg-[#0052CC] hover:bg-[#0043A8] text-white shadow-[0_6px_20px_rgba(101,170,224,0.45)] ring-4 ring-[#0052CC]/25 flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
      >
        <MessageCircle className="w-6 h-6" />
        <span className="sr-only">Задать вопрос</span>
      </button>

      {/* Ask a Question Dialog */}
      <Dialog open={chatOpen} onOpenChange={setChatOpen}>
        <DialogContent className="sm:max-w-[440px] rounded-[24px] p-6 bg-white">
          <DialogHeader>
            <DialogTitle className="text-[20px] font-semibold text-[#282828]">
              Служба поддержки платформы
            </DialogTitle>
            <DialogDescription className="text-[14px] text-[#8a8a8a]">
              Задайте вопрос о подаче идей, голосовании или подтверждении реализации
            </DialogDescription>
          </DialogHeader>
          {sent ? (
            <div className="p-4 rounded-[16px] bg-[#eefbff] text-[#282828] text-[14px] leading-5">
              Спасибо! Ваше обращение зарегистрировано. Ответ придет в раздел уведомлений.
            </div>
          ) : (
            <form onSubmit={handleSendQuestion} className="flex flex-col gap-3 mt-1">
              <div className="flex flex-col gap-1">
                <label className="text-[13px] font-medium text-[#282828]">Тема</label>
                <Input
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="h-10 rounded-[10px] border-[#dedede]"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[13px] font-medium text-[#282828]">
                  Ваш вопрос
                </label>
                <Textarea
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Опишите ваш вопрос..."
                  rows={4}
                  className="rounded-[10px] border-[#dedede]"
                />
              </div>
              <Button
                type="submit"
                className="h-10 rounded-[10px] bg-[#0052CC] hover:bg-[#0043A8] text-white font-medium uppercase"
              >
                <Send className="w-4 h-4 mr-2" />
                Отправить
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
