"use client";

import React, { useState } from "react";
import { DISTRICTS } from "@/lib/seed-data";
import { submitRealizationConfirmation } from "@/lib/api";
import { GalleryItem } from "@/lib/types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Camera, CheckCircle2, Upload } from "lucide-react";

const REALIZED_IDEAS_OPTIONS = [
  "Площадка для настольного тенниса в парке",
  "Новый остановочный павильон в Басманном районе",
  "Кулинарно-литературная встреча в библиотеке",
  "Творческие занятия в парке",
  "Встречи по интересам для старшего поколения",
  "Экологическое просвещение в парке",
  "Безопасные пешеходные переходы",
  "Велопарковка у общественного пространства",
];

const TAG_OPTIONS = [
  "ПАРКИ",
  "ТРАНСПОРТ",
  "БИБЛИОТЕКИ",
  "КУЛЬТУРНЫЕ МЕРОПРИЯТИЯ",
  "СОЦИАЛЬНАЯ ЗАЩИТА",
  "БЛАГОУСТРОЙСТВО",
  "СПОРТ",
];

export function ConfirmPhotoDialog({
  open,
  onOpenChange,
  onSubmitted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmitted?: (item: GalleryItem) => void;
}) {
  const [ideaTitle, setIdeaTitle] = useState(REALIZED_IDEAS_OPTIONS[0]);
  const [tag, setTag] = useState("ПАРКИ");
  const [district, setDistrict] = useState(DISTRICTS[0]);
  const [address, setAddress] = useState("");
  const [author, setAuthor] = useState("");
  const [comment, setComment] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string>("/images/gallery-pingpong.jpg");
  const [fileName, setFileName] = useState<string>("");
  const [success, setSuccess] = useState(false);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPreviewUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const created = submitRealizationConfirmation({
      ideaTitle,
      tag,
      district,
      address: address || "г. Москва",
      comment,
      image: previewUrl,
      author,
    });
    setSuccess(true);
    onSubmitted?.(created);
  }

  function handleClose(nextOpen: boolean) {
    if (!nextOpen) {
      setSuccess(false);
      setAddress("");
      setComment("");
      setFileName("");
    }
    onOpenChange(nextOpen);
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[540px] max-h-[92vh] overflow-y-auto rounded-[24px] p-6 bg-white">
        <DialogHeader>
          <DialogTitle className="text-[22px] font-semibold text-[#282828]">
            Подтвердить реализацию идеи
          </DialogTitle>
          <DialogDescription className="text-[14px] text-[#8a8a8a]">
            Загрузите фотографию реализованной идеи и получите до 1000 баллов в месяц
          </DialogDescription>
        </DialogHeader>

        {success ? (
          <div className="flex flex-col items-center text-center gap-4 py-6">
            <div className="w-14 h-14 rounded-full bg-[#059669]/15 text-[#059669] flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div>
              <h3 className="text-[18px] font-semibold text-[#282828] mb-1">
                Фотография опубликована в галерее!
              </h3>
              <p className="text-[14px] text-[#8a8a8a]">
                Подтверждение реализации успешно сохранено. Начислены баллы активности.
              </p>
            </div>
            <Button
              type="button"
              onClick={() => handleClose(false)}
              className="h-11 px-8 rounded-[12px] bg-[#0052CC] hover:bg-[#0043A8] text-white uppercase font-medium"
            >
              Готово
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4 mt-1">
            <div className="flex flex-col gap-1.5">
              <label className="text-[14px] font-medium text-[#282828]">
                Реализованная идея
              </label>
              <Select
                value={ideaTitle}
                onValueChange={(val) => val && setIdeaTitle(val)}
              >
                <SelectTrigger className="w-full h-11 rounded-[12px] border-[#dedede]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {REALIZED_IDEAS_OPTIONS.map((opt) => (
                    <SelectItem key={opt} value={opt}>
                      {opt}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-[14px] font-medium text-[#282828]">
                  Категория
                </label>
                <Select value={tag} onValueChange={(val) => val && setTag(val)}>
                  <SelectTrigger className="w-full h-11 rounded-[12px] border-[#dedede]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TAG_OPTIONS.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[14px] font-medium text-[#282828]">
                  Округ
                </label>
                <Select
                  value={district}
                  onValueChange={(val) => val && setDistrict(val)}
                >
                  <SelectTrigger className="w-full h-11 rounded-[12px] border-[#dedede]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DISTRICTS.map((d) => (
                      <SelectItem key={d} value={d}>
                        {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-[14px] font-medium text-[#282828]">
                  Адрес объекта
                </label>
                <Input
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Например, ул. Покровка, 41"
                  className="h-11 rounded-[12px] border-[#dedede]"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[14px] font-medium text-[#282828]">
                  Ваше имя
                </label>
                <Input
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="Иван П."
                  className="h-11 rounded-[12px] border-[#dedede]"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[14px] font-medium text-[#282828]">
                Фотография подтверждения
              </label>
              <label className="flex flex-col sm:flex-row items-center gap-4 p-3.5 rounded-[16px] border border-dashed border-[#0052CC] bg-[#eefbff]/50 cursor-pointer hover:bg-[#eefbff] transition-colors">
                <div className="w-24 h-20 rounded-[10px] overflow-hidden bg-[#E5E7EB] shrink-0">
                  <img
                    src={previewUrl}
                    alt="Предпросмотр фотографии"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 text-center sm:text-left">
                  <div className="inline-flex items-center gap-2 text-[14px] font-semibold text-[#1473e6]">
                    <Upload className="w-4 h-4" />
                    <span>{fileName || "Выбрать файл с устройства"}</span>
                  </div>
                  <p className="text-[12px] text-[#8a8a8a] mt-1">
                    JPG или PNG. Или оставьте предпросмотр по умолчанию для быстрого теста.
                  </p>
                </div>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[14px] font-medium text-[#282828]">
                Комментарий
              </label>
              <Textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Опишите результат реализации идеи..."
                rows={3}
                className="rounded-[12px] border-[#dedede]"
              />
            </div>

            <Button
              type="submit"
              className="w-full h-11 rounded-[12px] bg-[#0052CC] hover:bg-[#0043A8] text-white font-medium uppercase tracking-wide cursor-pointer"
            >
              <Camera className="w-4 h-4 mr-2" />
              Опубликовать подтверждение
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
