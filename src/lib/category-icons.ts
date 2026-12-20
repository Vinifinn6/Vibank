import {
  BookOpen,
  Briefcase,
  Car,
  Coffee,
  CreditCard,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Landmark,
  Music,
  Plane,
  Repeat,
  ShoppingBag,
  Sparkles,
  Tag,
  Utensils,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";

const CATEGORY_ICON_MAP: Record<string, LucideIcon> = {
  home: Home,
  utensils: Utensils,
  coffee: Coffee,
  "shopping-bag": ShoppingBag,
  car: Car,
  "heart-pulse": HeartPulse,
  "book-open": BookOpen,
  repeat: Repeat,
  briefcase: Briefcase,
  wallet: Wallet,
  "credit-card": CreditCard,
  gift: Gift,
  "graduation-cap": GraduationCap,
  landmark: Landmark,
  music: Music,
  plane: Plane,
  sparkles: Sparkles,
  wrench: Wrench,
  tag: Tag,
};

export function getCategoryIcon(iconName?: string | null): LucideIcon {
  if (!iconName) return Tag;
  return CATEGORY_ICON_MAP[iconName] ?? Tag;
}
