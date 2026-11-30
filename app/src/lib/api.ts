import { votingState } from "./voting-dates";
import {
  ARCHIVE_PROJECTS,
  DISTRICTS,
  INITIAL_GALLERY,
  INITIAL_IDEAS,
  INITIAL_NEWS,
  INITIAL_NOTIFICATIONS,
  INITIAL_STATS,
  INITIAL_VIDEOS,
  MAP_CLUSTERS,
  SPECIAL_PROJECTS,
  SPHERES,
} from "./seed-data";
import {
  ArchiveProjectItem,
  ConfirmRealizationInput,
  GalleryFilterParams,
  GalleryItem,
  IdeaComment,
  IdeaItem,
  IdeasFilterParams,
  MapClusterItem,
  NewsItem,
  NotificationItem,
  PlatformStats,
  ProposeIdeaInput,
  SpecialProjectItem,
  SphereItem,
  UserProfile,
  VideoItem,
  VoteChoice,
} from "./types";

const STORAGE_KEYS = {
  IDEAS: "yakutsk_ideas_v1",
  GALLERY: "yakutsk_gallery_v1",
  USER: "yakutsk_user_v1",
  NOTIFICATIONS: "yakutsk_notifications_v1",
  COOKIE_ACCEPTED: "yakutsk_cookie_accepted_v1",
};

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function readJson<T>(key: string, fallback: T): T {
  if (!isBrowser()) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function normalizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-zа-яё0-9\s]/gi, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3);
}

// --- Platform & Catalog Reads ---

export function getPlatformStats(): PlatformStats {
  const ideas = getStoredIdeas();
  const gallery = getStoredGallery();
  const extraIdeas = Math.max(0, ideas.length - INITIAL_IDEAS.length);
  const extraGallery = Math.max(0, gallery.length - INITIAL_GALLERY.length);
  return {
    ...INITIAL_STATS,
    participants: INITIAL_STATS.participants + extraIdeas,
    galleryPhotos: INITIAL_STATS.galleryPhotos + extraGallery,
  };
}

export function getSpheres(): SphereItem[] {
  return SPHERES;
}

export function getHomeSpheres(): SphereItem[] {
  return SPHERES.filter((s) => s.showOnHome).sort(
    (a, b) => (a.homeOrder ?? 99) - (b.homeOrder ?? 99)
  );
}

export function getDistricts(): string[] {
  return DISTRICTS;
}

export function getMapClusters(): MapClusterItem[] {
  return MAP_CLUSTERS;
}

export function getNews(search?: string): NewsItem[] {
  if (!search || !search.trim()) return INITIAL_NEWS;
  const q = search.trim().toLowerCase();
  return INITIAL_NEWS.filter(
    (n) =>
      n.title.toLowerCase().includes(q) ||
      n.tag.toLowerCase().includes(q) ||
      n.summary.toLowerCase().includes(q)
  );
}

export function getVideos(search?: string): VideoItem[] {
  if (!search || !search.trim()) return INITIAL_VIDEOS;
  const q = search.trim().toLowerCase();
  return INITIAL_VIDEOS.filter(
    (v) =>
      v.title.toLowerCase().includes(q) ||
      v.tag.toLowerCase().includes(q) ||
      v.description.toLowerCase().includes(q)
  );
}

export function getSpecialProjects(): SpecialProjectItem[] {
  return SPECIAL_PROJECTS;
}

export function getArchiveProjects(): ArchiveProjectItem[] {
  return ARCHIVE_PROJECTS;
}

// --- Ideas & Voting ---

function getStoredIdeas(): IdeaItem[] {
  const stored = readJson<IdeaItem[]>(STORAGE_KEYS.IDEAS, INITIAL_IDEAS);
  return stored.map(idea => {
    const seed = INITIAL_IDEAS.find(item => item.id === idea.id && item.survey);
    const user = getUserProfile();
    const votes = user.phone ? readJson<Record<string, VoteChoice>>(`yakutsk_demo_votes_${user.phone}`, {}) : {};
    return {...idea, ...(seed ? {survey:seed.survey, createdAt:seed.createdAt} : {}), userVote:votes[idea.id] ?? null};
  });
}

function saveIdeas(ideas: IdeaItem[]): void {
  writeJson(STORAGE_KEYS.IDEAS, ideas);
}

export function getIdeas(filters?: IdeasFilterParams): IdeaItem[] {
  let list = getStoredIdeas();
  if (!filters) return list;

  if (filters.onlyVoting) {
    list = list.filter((i) => votingState(i) === "active");
  }
  if (filters.unvotedOnly) {
    list = list.filter((i) => i.userVote === null);
  }
  if (filters.mineOnly) {
    list = list.filter((i) => Boolean(i.isMine));
  }
  if (filters.implementedOnly) {
    list = list.filter((i) => i.status === "implemented");
  }
  if (filters.sphereSlug && filters.sphereSlug !== "all") {
    list = list.filter((i) => i.sphereSlug === filters.sphereSlug);
  }
  if (filters.theme && filters.theme !== "all") {
    list = list.filter((i) => i.theme === filters.theme);
  }
  if (filters.district && filters.district !== "all") {
    list = list.filter((i) => i.district === filters.district);
  }
  return list;
}

export function getIdeaById(id: string): IdeaItem | undefined {
  return getStoredIdeas().find((i) => i.id === id);
}

export function voteIdea(id: string, choice: Exclude<VoteChoice, null>): IdeaItem[] {
  const user = getUserProfile();
  if (!user.isAuthenticated || !user.phone) throw new Error("Войдите по номеру телефона, чтобы голосовать.");
  const idea = getIdeaById(id);
  if (!idea || votingState(idea) !== "active") throw new Error("Голосование недоступно.");
  const key = `yakutsk_demo_votes_${user.phone}`;
  const votes = readJson<Record<string, VoteChoice>>(key, {});
  if (votes[id]) throw new Error("Вы уже приняли участие в данном голосовании.");
  const ideas = getStoredIdeas().map(i => i.id !== id ? i : {...i, likes:i.likes+Number(choice === "like"), dislikes:i.dislikes+Number(choice === "dislike"), abstentions:(i.abstentions ?? 0)+Number(choice === "abstain"), userVote:null});
  saveIdeas(ideas);
  writeJson(key, {...votes, [id]:choice});
  writeJson(STORAGE_KEYS.USER, {...user, points:user.points+2});
  return getStoredIdeas();
}

export function addIdeaComment(id: string, author: string, text: string): IdeaItem | undefined {
  const trimmed = text.trim();
  if (!trimmed) return getIdeaById(id);

  const newComment: IdeaComment = {
    id: `c-${Date.now()}`,
    author: author.trim() || "Житель Якутска",
    text: trimmed,
    createdAt: "только что",
  };

  let updated: IdeaItem | undefined;
  const ideas = getStoredIdeas().map((idea) => {
    if (idea.id !== id) return idea;
    updated = { ...idea, comments: [newComment, ...idea.comments] };
    return updated;
  });
  saveIdeas(ideas);
  return updated;
}

export function findSimilarIdeas(queryText: string, sphereSlug?: string): IdeaItem[] {
  const words = normalizeWords(queryText);
  const ideas = getStoredIdeas();
  if (words.length === 0) return [];

  const scored = ideas
    .map((idea) => {
      const targetWords = normalizeWords(`${idea.title} ${idea.description} ${idea.theme}`);
      let matches = 0;
      for (const w of words) {
        const stem = w.slice(0, Math.min(5, w.length));
        if (targetWords.some((tw) => tw.includes(stem) || stem.includes(tw.slice(0, 4)))) {
          matches += 1;
        }
      }
      if (sphereSlug && idea.sphereSlug === sphereSlug && matches > 0) {
        matches += 1;
      }
      return { idea, matches };
    })
    .filter((entry) => entry.matches >= 1)
    .sort((a, b) => b.matches - a.matches)
    .slice(0, 3)
    .map((entry) => entry.idea);

  return scored;
}

export function createIdea(input: ProposeIdeaInput): IdeaItem {
  const sphere = SPHERES.find((s) => s.slug === input.sphereSlug) ?? SPHERES[0];
  const user = getUserProfile();
  const newIdea: IdeaItem = {
    id: `idea-user-${Date.now()}`,
    title: input.title.trim(),
    description: input.description.trim(),
    author: input.author?.trim() || (user.isAuthenticated ? user.name : "Вы (житель Якутска)"),
    sphereSlug: sphere.slug,
    sphereName: sphere.name,
    theme: input.theme || sphere.themes[0],
    district: input.district || DISTRICTS[0],
    address: input.address?.trim() || undefined,
    status: "under_review",
    likes: 0,
    dislikes: 0,
    userVote: null,
    daysLeft: 30,
    createdAt: new Date().toISOString().slice(0, 10),
    isMine: true,
    photos: input.photos && input.photos.length > 0 ? input.photos : undefined,
    comments: [],
  };
  const next = [newIdea, ...getStoredIdeas()];
  saveIdeas(next);
  return newIdea;
}

// --- Gallery of Implemented Ideas ---

function getStoredGallery(): GalleryItem[] {
  return readJson<GalleryItem[]>(STORAGE_KEYS.GALLERY, INITIAL_GALLERY);
}

function saveGallery(items: GalleryItem[]): void {
  writeJson(STORAGE_KEYS.GALLERY, items);
}

export function getGalleryTags(): string[] {
  const tags = new Set<string>();
  for (const item of getStoredGallery()) {
    tags.add(item.tag);
  }
  return Array.from(tags);
}

export function getGalleryItems(filters?: GalleryFilterParams): GalleryItem[] {
  let list = [...getStoredGallery()];
  if (!filters) return list;

  if (filters.search && filters.search.trim()) {
    const q = filters.search.trim().toLowerCase();
    list = list.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.address.toLowerCase().includes(q) ||
        item.author.toLowerCase().includes(q) ||
        item.tag.toLowerCase().includes(q)
    );
  }
  if (filters.tag && filters.tag !== "all") {
    list = list.filter((item) => item.tag === filters.tag);
  }
  if (filters.type && filters.type !== "all") {
    list = list.filter((item) => item.type === filters.type);
  }
  if (filters.sort === "popular") {
    list.sort((a, b) => b.likes - a.likes);
  }
  return list;
}

export function toggleGalleryLike(id: string): GalleryItem[] {
  const items = getStoredGallery().map((item) => {
    if (item.id !== id) return item;
    const likedByMe = !item.likedByMe;
    const likes = likedByMe ? item.likes + 1 : Math.max(0, item.likes - 1);
    return { ...item, likedByMe, likes };
  });
  saveGallery(items);
  return items;
}

export function submitRealizationConfirmation(input: ConfirmRealizationInput): GalleryItem {
  const user = getUserProfile();
  const created: GalleryItem = {
    id: `gal-user-${Date.now()}`,
    title: input.ideaTitle.trim(),
    author: input.author?.trim() || (user.isAuthenticated ? user.name : "Участник проекта"),
    tag: input.tag || "БЛАГОУСТРОЙСТВО",
    type: "photo",
    likes: 1,
    likedByMe: true,
    image: input.image || "/images/hero-bus-stop.jpg",
    address: input.address.trim() || "г. Якутск",
    district: input.district || DISTRICTS[0],
    date: new Date().toLocaleDateString("ru-RU"),
    comment: input.comment.trim() || undefined,
  };
  const next = [created, ...getStoredGallery()];
  saveGallery(next);
  return created;
}

// --- Session, Notifications & Cookie Preferences ---

const DEFAULT_USER: UserProfile = {
  isAuthenticated: false,
  name: "Алексей Соколов",
  points: 1250,
};

export function getUserProfile(): UserProfile {
  return readJson<UserProfile>(STORAGE_KEYS.USER, DEFAULT_USER);
}

export function loginDemoUser(name = "Алексей Соколов", phone?: string): UserProfile {
  const next: UserProfile = { isAuthenticated: true, name, phone, points: 0 };
  writeJson(STORAGE_KEYS.USER, next);
  return next;
}

export function logoutDemoUser(): UserProfile {
  const next: UserProfile = { ...DEFAULT_USER, isAuthenticated: false };
  writeJson(STORAGE_KEYS.USER, next);
  return next;
}

export function getNotifications(): NotificationItem[] {
  return readJson<NotificationItem[]>(STORAGE_KEYS.NOTIFICATIONS, INITIAL_NOTIFICATIONS);
}

export function markNotificationsRead(): NotificationItem[] {
  const next = getNotifications().map((n) => ({ ...n, read: true }));
  writeJson(STORAGE_KEYS.NOTIFICATIONS, next);
  return next;
}

export function getCookieAccepted(): boolean {
  return readJson<boolean>(STORAGE_KEYS.COOKIE_ACCEPTED, false);
}

export function acceptCookies(): void {
  writeJson(STORAGE_KEYS.COOKIE_ACCEPTED, true);
}
