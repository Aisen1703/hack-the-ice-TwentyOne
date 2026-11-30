export type IdeaStatus = "voting" | "implemented" | "under_review";
export type VoteChoice = "like" | "dislike" | "abstain" | null;

export interface IdeaComment {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface IdeaItem {
  id: string;
  title: string;
  description: string;
  author: string;
  sphereSlug: string;
  sphereName: string;
  theme: string;
  district: string;
  address?: string;
  status: IdeaStatus;
  likes: number;
  dislikes: number;
  abstentions?: number;
  userVote: VoteChoice;
  daysLeft: number;
  survey?: { id: number; question: string; description: string; startsAt: string; endsAt: string; status: string };
  createdAt: string;
  isMine?: boolean;
  photos?: string[];
  comments: IdeaComment[];
}

export interface SphereTheme {
  id: string;
  title: string;
}

export interface SphereItem {
  slug: string;
  name: string;
  description: string;
  color: string;
  isNew?: boolean;
  showOnHome?: boolean;
  homeOrder?: number;
  themes: string[];
}

export interface GalleryItem {
  id: string;
  title: string;
  author: string;
  tag: string;
  type: "photo" | "video";
  likes: number;
  likedByMe: boolean;
  image: string;
  address: string;
  district: string;
  date: string;
  comment?: string;
}

export interface NewsItem {
  id: string;
  tag: string;
  tagColor: string;
  date: string;
  title: string;
  summary: string;
  content: string;
  image: string;
}

export interface VideoItem {
  id: string;
  tag: string;
  date: string;
  title: string;
  description: string;
  duration: string;
  image: string;
}

export interface SpecialProjectItem {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  image: string;
  featured?: boolean;
  participants: string;
  ideasCount: string;
}

export interface ArchiveProjectItem {
  id: string;
  slug: string;
  period: string;
  title: string;
  badgeTop?: string | null;
  resultBadge: string;
  goal: string;
  participantsText: string;
  accentColor: string;
  coverImage: string;
}

export interface MapClusterItem {
  id: string;
  district: string;
  count: number;
  implemented: number;
  voting: number;
  xPercent: number;
  yPercent: number;
  topIdea: string;
}

export interface UserProfile {
  isAuthenticated: boolean;
  phone?: string;
  name: string;
  points: number;
}

export interface NotificationItem {
  id: string;
  title: string;
  text: string;
  date: string;
  read: boolean;
}

export interface PlatformStats {
  participants: number;
  themesCount: number;
  completedProjects: number;
  implementedIdeas: number;
  galleryPhotos: number;
  openForConfirmation: number;
}

export interface IdeasFilterParams {
  onlyVoting?: boolean;
  unvotedOnly?: boolean;
  mineOnly?: boolean;
  implementedOnly?: boolean;
  sphereSlug?: string;
  theme?: string;
  district?: string;
}

export interface GalleryFilterParams {
  search?: string;
  tag?: string;
  type?: "all" | "photo" | "video";
  sort?: "popular" | "newest";
}

export interface ProposeIdeaInput {
  title: string;
  description: string;
  sphereSlug: string;
  theme: string;
  district: string;
  address?: string;
  author?: string;
  photos?: string[];
}

export interface ConfirmRealizationInput {
  ideaTitle: string;
  tag: string;
  district: string;
  address: string;
  comment: string;
  image: string;
  author?: string;
}
