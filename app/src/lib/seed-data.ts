import districtData from "@/constants/data_Yakutsk.json";
import survey from "@/constants/example_survey_Yakutsk.json";
import example from "@/constants/example_init_Yakutsk.json";
import {
  IdeaItem,
  MapClusterItem,
  NotificationItem,
  PlatformStats,
  SpecialProjectItem,
  SphereItem,
} from "./types";

export {
  ARCHIVE_PROJECTS,
  INITIAL_GALLERY,
  INITIAL_NEWS,
  INITIAL_VIDEOS,
} from "./catalog-data";

export const DISTRICTS = districtData.districts.map(d => d.label);

export const INITIAL_STATS: PlatformStats = {
  participants: 569181,
  themesCount: 51,
  completedProjects: 60,
  implementedIdeas: 8800,
  galleryPhotos: 68000,
  openForConfirmation: 10,
};

export const SPHERES: SphereItem[] = [{"slug": "transport", "name": "Транспорт", "description": "Транспорт", "color": "#0052CC", "themes": ["Транспорт"]}, {"slug": "ecology", "name": "Экология", "description": "Экология", "color": "#0052CC", "themes": ["Экология"]}, {"slug": "roads", "name": "Дороги", "description": "Дороги", "color": "#0052CC", "themes": ["Дороги"]}, {"slug": "improvement", "name": "Благоустройство", "description": "Благоустройство", "color": "#0052CC", "themes": ["Благоустройство"]}, {"slug": "social", "name": "Социальная сфера", "description": "Социальная сфера", "color": "#0052CC", "themes": ["Социальная сфера"]}, {"slug": "other", "name": "Другое", "description": "Другое", "color": "#0052CC", "themes": ["Другое"]}];

export const INITIAL_IDEAS: IdeaItem[] = [
 {id:String(example.id),title:example.title,description:example.description,author:"Житель Якутска",sphereSlug:"improvement",sphereName:"Благоустройство",theme:"Благоустройство",district:DISTRICTS[example.district_id-1],status:"voting",likes:0,dislikes:0,userVote:null,daysLeft:10,survey: {id:survey.id,question:survey.question,description:survey.description,startsAt:survey.starts_at,endsAt:survey.ends_at,status:survey.status},createdAt:example.created_at,comments:[]},
  {
    "id": "demo-stop",
    "title": "Установка новой тёплой остановки у школы",
    "description": "Закрытый отапливаемый павильон с табло прибытия транспорта.",
    "author": "Житель Якутска",
    "sphereSlug": "transport",
    "sphereName": "Транспорт",
    "theme": "Благоустройство",
    "district": "Хатасский наслег",
    "status": "voting",
    "likes": 412,
    "dislikes": 88,
    "userVote": null,
    "daysLeft": 15,
    "createdAt": "2026-11-29",
    "comments": []
  },
  {
    "id": "2",
    "title": "Увеличение автобусов на маршруте №2 в час пик",
    "description": "Добавление двух дополнительных автобусов в утренний и вечерний час пик.",
    "author": "Житель Якутска",
    "sphereSlug": "transport",
    "sphereName": "Транспорт",
    "theme": "Благоустройство",
    "district": "Автодорожный округ",
    "status": "implemented",
    "likes": 210,
    "dislikes": 20,
    "userVote": null,
    "daysLeft": 15,
    "createdAt": "2026-11-29",
    "comments": []
  },
  {
    "id": "3",
    "title": "Озеленение сквера и высадка 45 саженцев берёзы и рябины",
    "description": "Благоустройство общественного пространства.",
    "author": "Житель Якутска",
    "sphereSlug": "ecology",
    "sphereName": "Экология",
    "theme": "Благоустройство",
    "district": "Центральный округ",
    "status": "implemented",
    "likes": 120,
    "dislikes": 10,
    "userVote": null,
    "daysLeft": 15,
    "createdAt": "2026-11-29",
    "comments": []
  }
];

export const SPECIAL_PROJECTS: SpecialProjectItem[] = [
  {
    id: "sp-ny2026",
    slug: "newyear2026",
    title: "Новый год 2026",
    subtitle: "Праздничный спецпроект",
    description:
      "Празднуйте вместе с нами! Узнайте, как современные цифровые решения преображают столицу и участвуйте в увлекательных играх!",
    image: "/images/special-ny2026.jpg",
    featured: true,
    participants: "142 000+",
    ideasCount: "Интерактивный спецпроект",
  },
  {
    id: "sp-9years",
    slug: "9years",
    title: "9 лет «Городу идей»",
    subtitle: "Юбилей платформы",
    description: "Платформа «Город идей» в 2023 году отметила 9 лет!",
    image: "/images/hero-dream-city.jpg",
    participants: "500 000+",
    ideasCount: "История побед",
  },
  {
    id: "sp-sport",
    slug: "moscowsport",
    title: "Город обсуждает московский спорт",
    subtitle: "Спортивная медиаплатформа",
    description:
      "Масштабный проект по развитию спорта в уникальном формате медиаплатформы",
    image: "/images/news-sport.jpg",
    participants: "42 150",
    ideasCount: "176 идей приняты",
  },
  {
    id: "sp-business",
    slug: "moscowbusiness",
    title: "Город предпринимает",
    subtitle: "Медиаплатформа для бизнеса",
    description:
      "Масштабный проект по развитию бизнес-сферы столицы в формате медиаплатформы",
    image: "/images/promo-volunteer.jpg",
    participants: "28 400",
    ideasCount: "82 идеи приняты",
  },
  {
    id: "sp-ny2025",
    slug: "newyear2025",
    title: "Новый год 2025",
    subtitle: "Итоги года",
    description: "Достижения электронных проектов за 2024 год",
    image: "/images/promo-tram.jpg",
    participants: "118 000",
    ideasCount: "Праздничный маршрут",
  },
  {
    id: "sp-culture",
    slug: "culturestandards",
    title: "Город обсуждает стандарты культурного досуга",
    subtitle: "Культура и досуг",
    description:
      "Масштабный проект по развитию культуры в уникальном формате медиаплатформы",
    image: "/images/gallery-concert.jpg",
    participants: "31 900",
    ideasCount: "110 идей приняты",
  },
  {
    id: "sp-ny2024",
    slug: "newyear2024",
    title: "Новый год 2024",
    subtitle: "Итоги 2023 года",
    description: "Достижения электронных проектов за 2023 год",
    image: "/images/special-ny2026.jpg",
    participants: "96 000",
    ideasCount: "Спецвыпуск",
  },
  {
    id: "sp-leisure",
    slug: "cityleisure",
    title: "Досуг в городе",
    subtitle: "Виртуальное путешествие",
    description: "Вперед в виртуальное путешествие по столице!",
    image: "/images/gallery-pingpong.jpg",
    participants: "54 300",
    ideasCount: "Гид по столице",
  },
];

export const MAP_CLUSTERS: MapClusterItem[] = [
  {
    id: "c-sao",
    district: "САО / СВАО",
    count: 698,
    implemented: 512,
    voting: 186,
    xPercent: 54,
    yPercent: 16,
    topIdea: "Велодорожки и спортивные площадки",
  },
  {
    id: "c-szao",
    district: "СЗАО",
    count: 69,
    implemented: 48,
    voting: 21,
    xPercent: 12,
    yPercent: 32,
    topIdea: "Озеленение набережных",
  },
  {
    id: "c-zao",
    district: "ЗАО",
    count: 302,
    implemented: 224,
    voting: 78,
    xPercent: 31,
    yPercent: 45,
    topIdea: "Обновление парковых маршрутов",
  },
  {
    id: "c-cao",
    district: "ЦАО",
    count: 1810,
    implemented: 1490,
    voting: 320,
    xPercent: 51,
    yPercent: 48,
    topIdea: "Трамвайные платформы и остановки",
  },
  {
    id: "c-vao",
    district: "ВАО",
    count: 163,
    implemented: 118,
    voting: 45,
    xPercent: 86,
    yPercent: 41,
    topIdea: "Благоустройство парка Сокольники",
  },
  {
    id: "c-tinao",
    district: "ТиНАО",
    count: 57,
    implemented: 35,
    voting: 22,
    xPercent: 11,
    yPercent: 68,
    topIdea: "Новые автобусные остановки и парковки СИМ",
  },
  {
    id: "c-yuzao",
    district: "ЮЗАО",
    count: 483,
    implemented: 372,
    voting: 111,
    xPercent: 30,
    yPercent: 78,
    topIdea: "Безопасные пешеходные переходы",
  },
  {
    id: "c-yuao",
    district: "ЮАО",
    count: 216,
    implemented: 164,
    voting: 52,
    xPercent: 68,
    yPercent: 82,
    topIdea: "Модернизация дворовых площадок",
  },
  {
    id: "c-yuvao",
    district: "ЮВАО",
    count: 190,
    implemented: 142,
    voting: 48,
    xPercent: 87,
    yPercent: 66,
    topIdea: "Экологические маршруты у Москвы-реки",
  },
];

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: "notif-1",
    title: "Открыто новое голосование",
    text: "Оцените новые инициативы в разделе «Оценить идею» и получите баллы активности.",
    date: "Сегодня",
    read: false,
  },
  {
    id: "notif-2",
    title: "Подтвердите реализацию идей",
    text: "Загружайте фотографии реализованных идей в галерее и получайте до 1000 баллов в месяц.",
    date: "Вчера",
    read: false,
  },
];

export const EXTERNAL_PORTALS = [
  { id: "ed", name: "Электронный дом", href: "https://ed.mos.ru/" },
  { id: "ag", name: "Активный гражданин", href: "https://ag.mos.ru/" },
  { id: "deti", name: "Детям", href: "https://det.mos.ru/" },
  { id: "ng", name: "Наш город", href: "https://gorod.mos.ru/" },
  { id: "gz", name: "Город заданий", href: "https://gz.mos.ru/" },
  { id: "mp", name: "Миллион призов", href: "https://ag-vmeste.ru/" },
  { id: "uslugi", name: "Мосуслуги Online", href: "https://www.mos.ru/services/" },
];

export const TOP_ECOSYSTEM_LINKS = [
  { label: "Выполняй задания", href: "https://gz.mos.ru/" },
  { label: "Детям", href: "https://det.mos.ru/" },
  { label: "Сообщи о проблеме", href: "https://gorod.mos.ru/form" },
  { label: "Голосуй", href: "https://ag.mos.ru/home/" },
  { label: "Используй баллы", href: "https://ag-vmeste.ru/main" },
  { label: "Управляй домом", href: "https://ed.mos.ru/" },
];
