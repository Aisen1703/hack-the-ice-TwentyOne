export type Lang = "ru" | "sah";

export interface CategoryMeta {
  code: "roads" | "transport" | "improvement" | "housing" | "social" | "ecology";
  ru: string;
  sah: string;
  descRu: string;
  descSah: string;
  image: string;
}

export const CATEGORIES: CategoryMeta[] = [
  {
    code: "roads",
    ru: "Дороги",
    sah: "Суоллар",
    descRu: "Ремонт дорог, тротуары, пешеходные переходы, разметка и светофоры.",
    descSah: "Суол өрөмүөнэ, тротуардар, сатыы туорааһыннар уонна светофордар.",
    image: "/images/news-crosswalk.jpg",
  },
  {
    code: "transport",
    ru: "Общественный транспорт",
    sah: "Уопсастыбаннай тырааныспар",
    descRu: "Тёплые остановки, расписание автобусов, маршрутная сеть Якутска и пригородов.",
    descSah: "Сылаас тохтобуллар, оптуобус расписаниета, куорат уонна нэһилиэктэр маршруттара.",
    image: "/images/hero-bus-stop.jpg",
  },
  {
    code: "improvement",
    ru: "Благоустройство",
    sah: "Тупсаран оҥоруу",
    descRu: "Дворы, скверы, детские и спортивные площадки, скамейки и общественные пространства.",
    descSah: "Тиэргэннэр, искибиэрдэр, оҕо уонна спорт былаһааккалара, олоппостор.",
    image: "/images/hero-dream-city.jpg",
  },
  {
    code: "housing",
    ru: "ЖКХ",
    sah: "Дьиэ-уот, ЖКХ",
    descRu: "Уличное и дворовое освещение, расчистка снега, водоотведение и сети.",
    descSah: "Уулусса уонна тиэргэн сырдатыыта, хаары ыраастааһын, уу-хаар ситимнэрэ.",
    image: "/images/gallery-longevity.jpg",
  },
  {
    code: "social",
    ru: "Социальная сфера",
    sah: "Социальнай эйгэ",
    descRu: "Доступная среда, пандусы, школы, поликлиники, библиотеки и культурные центры.",
    descSah: "Табыгастаах эйгэ, пандустар, оскуолалар, поликлиникалар, бибилэтиэкэлэр.",
    image: "/images/gallery-concert.jpg",
  },
  {
    code: "ecology",
    ru: "Экология",
    sah: "Экология",
    descRu: "Озеленение, посадка деревьев, очистка озёр, раздельный сбор и вывоз отходов.",
    descSah: "Мас олордуута, күөллэри ыраастааһын, бөҕү арааран хомуйуу.",
    image: "/images/gallery-craft.jpg",
  },
];

export const STATUS_LABELS: Record<string, { ru: string; sah: string }> = {
  pending_moderation: { ru: "На модерации", sah: "Бэрэбиэркэҕэ" },
  published: { ru: "Опубликовано", sah: "Бэчээттэннэ" },
  voting: { ru: "Голосование", sah: "Куоластааһын" },
  planned: { ru: "В плане работ", sah: "Үлэ былааныгар" },
  in_progress: { ru: "В работе", sah: "Үлэ бара турар" },
  completed: { ru: "Реализовано", sah: "Олоххо киирдэ" },
  rejected: { ru: "Отклонена", sah: "Аккаастанна" },
  merged: { ru: "Объединена с дублем", sah: "Хос этиини кытта холбонно" },
};

export const IMPL_LABELS: Record<string, { ru: string; sah: string }> = {
  planned: { ru: "В плане работ", sah: "Үлэ былааныгар" },
  in_progress: { ru: "В работе", sah: "Үлэ бара турар" },
  completed: { ru: "Реализовано", sah: "Олоххо киирдэ" },
};

const DICT = {
  ru: {
    brand: "ЯКУТСК РЕШАЕТ",
    brandFull: "Якутск Решает · Окружная администрация г. Якутска",
    navVotes: "Инициативы",
    navMap: "Карта 15 округов",
    navResults: "Итоги",
    navRating: "Рейтинг",
    navModerator: "Модератор",
    navProfile: "Профиль",
    navLogin: "Войти",
    navLogout: "Выйти",
    navPropose: "+ Предложить идею",
    a11yToggle: "Для слабовидящих",
    a11yNormal: "Обычная версия",
    a11yTitle: "Версия для слабовидящих",
    a11yFontSize: "Размер шрифта:",
    a11yColor: "Цвет:",
    a11yColorDefault: "Обычная",
    a11yColorMono: "Чёрно-белая",
    a11yColorYellow: "Жёлтая на чёрном",
    a11yColorBlue: "Синяя на голубом",
    a11yHideImages: "Скрыть изображения",
    a11yShowImages: "Показать изображения",
    a11yReset: "Сбросить",
    heroTitle: "Ваш голос меняет Якутск и пригородные наслеги",
    heroDesc:
      "Официальная платформа городских инициатив для всех 15 округов. Подача идеи за 30 секунд и защищённые голосования.",
    heroCtaPropose: "+ Предложить идею за 30 сек",
    heroCtaVotes: "Смотреть активные опросы",
    card1Title: "⚡ Окно в 30 секунд",
    card1Desc: "Быстрая подача идеи с геометкой, автосохранением черновика и до 3 фото.",
    card2Title: "🛡 1 житель = 1 голос",
    card2Desc: "Надёжная защита от повторного голосования (телефон и ЕСИА без СНИЛС) и прозрачные итоги.",
    card3Title: "👁 Доступно каждому (60+)",
    card3Desc: "Крупный шрифт до 150%, 3 контрастные схемы ГОСТ и скрытие изображений.",
    loading: "Загрузка...",
    allDistricts: "Все 15 округов",
    allCategories: "Все сферы",
    allStatuses: "Все статусы",
    searchPlaceholder: "Поиск по заголовку и описанию...",
    resetFilters: "Сбросить фильтры",
    emptyList: "По выбранным фильтрам записей не найдено.",
    votesPageTitle: "Инициативы и голосования Якутска",
    surveysSectionTitle: "Официальные опросы",
    ideasSectionTitle: "Инициативы жителей",
    pinnedProtected: "Защищённый опрос #1",
    activeVoting: "Идёт голосование",
    closedVoting: "Завершено",
    voteButton: "Проголосовать",
    alreadyVoted: "Вы уже проголосовали",
    supportBtn: "Поддержать",
    supportedBtn: "Вы поддержали",
    officialReply: "Официальный ответ ОА г. Якутска",
    officialDecision: "Официальное решение ОА г. Якутска",
    commentsTitle: "Комментарии жителей",
    commentPlaceholder: "Напишите конструктивный комментарий...",
    sendComment: "Отправить",
    pointsUnit: "баллов",
    proposeTitle: "Предложить инициативу",
    proposeSubtitle:
      "Выберите сферу и округ Якутска, укажите точку на карте и при желании прикрепите до 3 фотографий.",
    mapTitle: "Интерактивная карта 15 округов Якутска",
    resultsTitle: "Итоги и решения («Было / Стало»)",
    ratingTitle: "Рейтинг активных жителей Якутска",
    profileTitle: "Личный кабинет",
    loginTitle: "Вход на портал «Якутск Решает»",
    moderatorTitle: "Панель модератора ОА г. Якутска",
    beforeLabel: "Было",
    afterLabel: "Стало",
    openDetails: "Подробнее",
    openSurvey: "К опросу",
    mineOnly: "Мои идеи",
  },
  sah: {
    brand: "ДЬОКУУСКАЙ БЫҺААРАР",
    brandFull: "Дьокуускай Быһаарар · Дьокуускай куорат Дьаһалтата",
    navVotes: "Көҕүлээһиннэр",
    navMap: "15 уокурук каартата",
    navResults: "Түмүктэр",
    navRating: "Рейтинг",
    navModerator: "Модератор",
    navProfile: "Кэбиниэт",
    navLogin: "Киирии",
    navLogout: "Тахсыы",
    navPropose: "+ Идея киллэр",
    a11yToggle: "Мөлтөхтүк көрөөччүлэргэ",
    a11yNormal: "Көннөрү көрүҥ",
    a11yTitle: "Мөлтөхтүк көрөөччүлэргэ көрүҥ",
    a11yFontSize: "Шрифт кээмэйэ:",
    a11yColor: "Өҥө:",
    a11yColorDefault: "Көннөрү",
    a11yColorMono: "Хара-маҥан",
    a11yColorYellow: "Хараҕа араҕас",
    a11yColorBlue: "Күөххэ хараҥа күөх",
    a11yHideImages: "Хаартысканы кистээ",
    a11yShowImages: "Хаартысканы көрдөр",
    a11yReset: "Төнүннэр",
    heroTitle: "Эн куолаһыҥ Дьокуускайы уонна нэһилиэктэри уларытар",
    heroDesc:
      "Бары 15 уокурукка аналлаах куорат көҕүлээһиннэрин официальнай платформата. 30 сөкүүндэнэн идея киллэриҥ.",
    heroCtaPropose: "+ 30 сөкүүндэнэн идея киллэр",
    heroCtaVotes: "Көхтөөх куоластааһыннары көрүү",
    card1Title: "⚡ 30 сөкүүндэ иһигэр",
    card1Desc: "Гео-туочукалаах, черновиктаах уонна 3 диэри хаартыскалаах түргэн этии.",
    card2Title: "🛡 1 олохтоох = 1 куолас",
    card2Desc: "Хатылааһынтан эрэллээх көмүскэл (төлөпүөн уонна ЕСИА) уонна аһаҕас бэрэбиэркэ.",
    card3Title: "👁 Хас биирдии киһиэхэ (60+)",
    card3Desc: "150% диэри бөдөҥ шрифт, 3 ГОСТ контраст өҥө уонна ойууну кистээһин.",
    loading: "Хачайданар...",
    allDistricts: "Бары 15 уокурук",
    allCategories: "Бары хайысхалар",
    allStatuses: "Бары туруктар",
    searchPlaceholder: "Аатынан уонна ис хоһоонунан көрдөөһүн...",
    resetFilters: "Сиидэни ыраастаа",
    emptyList: "Талыллыбыт сиидэнэн сурук көстүбэтэ.",
    votesPageTitle: "Дьокуускай көҕүлээһиннэрэ уонна куоластааһыннара",
    surveysSectionTitle: "Официальнай куоластааһыннар",
    ideasSectionTitle: "Олохтоохтор көҕүлээһиннэрэ",
    pinnedProtected: "Харыстаммыт опрос #1",
    activeVoting: "Куоластааһын барар",
    closedVoting: "Түмүктэннэ",
    voteButton: "Куоластаа",
    alreadyVoted: "Эн номнуо куоластаабыккын",
    supportBtn: "Өйүүбүн",
    supportedBtn: "Эн өйөөтүҥ",
    officialReply: "Дьокуускай Дьаһалтатын официальнай хоруйа",
    officialDecision: "Дьокуускай Дьаһалтатын быһаарыыта",
    commentsTitle: "Олохтоохтор санаалара",
    commentPlaceholder: "Санааҕытын суруйуҥ...",
    sendComment: "Ыытыы",
    pointsUnit: "баал",
    proposeTitle: "Көҕүлээһин киллэрии",
    proposeSubtitle:
      "Дьокуускай уокуругун уонна хайысхатын талыҥ, каартаҕа бэлиэтээҥ уонна 3 диэри хаартыска сыһыарыҥ.",
    mapTitle: "Дьокуускай 15 уокуругун интерактивнай каартата",
    resultsTitle: "Түмүктэр уонна быһаарыылар («Урут / Билигин»)",
    ratingTitle: "Дьокуускай көхтөөх олохтоохторун рейтинга",
    profileTitle: "Тус кэбиниэт",
    loginTitle: "«Дьокуускай Быһаарар» порталга киирии",
    moderatorTitle: "Дьокуускай Дьаһалтатын модераторын панела",
    beforeLabel: "Урут",
    afterLabel: "Билигин",
    openDetails: "Сиһилии",
    openSurvey: "Опроска",
    mineOnly: "Мин идеяларым",
  },
} as const;

export type DictKey = keyof typeof DICT.ru;

export function t(lang: Lang, key: DictKey): string {
  return DICT[lang][key] || DICT.ru[key];
}

export function pickLang(lang: Lang, ruText?: string | null, sahText?: string | null): string {
  if (lang === "sah" && sahText && sahText.trim().length > 0) {
    return sahText;
  }
  return ruText || "";
}

export function categoryLabel(lang: Lang, code: string): string {
  const found = CATEGORIES.find((c) => c.code === code);
  if (!found) return code;
  return lang === "sah" ? found.sah : found.ru;
}

export function statusLabel(lang: Lang, status: string): string {
  const found = STATUS_LABELS[status];
  if (!found) return status;
  return lang === "sah" ? found.sah : found.ru;
}

export function implLabel(lang: Lang, status?: string | null): string {
  if (!status) return "";
  const found = IMPL_LABELS[status];
  if (!found) return status;
  return lang === "sah" ? found.sah : found.ru;
}
