import { Award, BookOpen, Clock, Crown, Flame, Footprints, GraduationCap, Library, MessageCircleHeart, Swords, Target, Star, Trophy, Zap, type LucideProps } from 'lucide-react';
const MAP = { award: Award, 'book-open': BookOpen, clock: Clock, crown: Crown, flame: Flame, footprints: Footprints, 'graduation-cap': GraduationCap, library: Library, 'message-circle-heart': MessageCircleHeart, swords: Swords, target: Target, star: Star, trophy: Trophy, zap: Zap };
export const BADGE_ICONS = Object.keys(MAP);
export function BadgeIcon({ name, ...p }: { name: string } & LucideProps) { const I = MAP[name as keyof typeof MAP] ?? Award; return <I {...p} />; }
