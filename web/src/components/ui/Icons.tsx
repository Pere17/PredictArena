import type { SVGProps } from "react";
import type { SportId } from "@/data/types";

type P = SVGProps<SVGSVGElement> & { size?: number };
const base = (size = 20, rest: SVGProps<SVGSVGElement> = {}) => ({
  width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
  strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true, ...rest,
});

export const SearchIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>;
export const SunIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>;
export const MoonIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" /></svg>;
export const CrownIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><path d="m3 7 4.5 4L12 4l4.5 7L21 7l-2 11H5L3 7Z" /><path d="M5 21h14" /></svg>;
export const MenuIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><path d="M4 7h16M4 12h16M4 17h16" /></svg>;
export const CloseIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><path d="M6 6l12 12M18 6 6 18" /></svg>;
export const ArrowRight = ({ size, ...p }: P) => <svg {...base(size, p)}><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
export const ChevronDown = ({ size, ...p }: P) => <svg {...base(size, p)}><path d="m6 9 6 6 6-6" /></svg>;
export const ChevronLeft = ({ size, ...p }: P) => <svg {...base(size, p)}><path d="m15 6-6 6 6 6" /></svg>;
export const ChevronRight = ({ size, ...p }: P) => <svg {...base(size, p)}><path d="m9 6 6 6-6 6" /></svg>;
export const LockIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>;
export const StarIcon = ({ size, filled, ...p }: P & { filled?: boolean }) => <svg {...base(size, p)} fill={filled ? "currentColor" : "none"}><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z" /></svg>;
export const CheckIcon = ({ size, ...p }: P) => <svg {...base(size, p)} strokeWidth={2.4}><path d="m5 12.5 4.5 4.5L19 7" /></svg>;
export const XIcon = ({ size, ...p }: P) => <svg {...base(size, p)} strokeWidth={2.4}><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></svg>;
export const ShieldIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6l-8-3Z" /><path d="m9 12 2 2 4-4" /></svg>;
export const ClockIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
export const SparkIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" /></svg>;
export const ChartIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>;
export const LayersIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 13 9 5 9-5" /></svg>;
export const EyeIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></svg>;
export const TargetIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></svg>;
export const RefreshIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><path d="M20 11a8 8 0 0 0-14.6-4.5M4 4v4h4M4 13a8 8 0 0 0 14.6 4.5M20 20v-4h-4" /></svg>;
export const GridIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>;
export const BellIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4l2-2Z" /><path d="M10 21h4" /></svg>;
export const MailIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg>;
export const CardIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><rect x="2.5" y="5" width="19" height="14" rx="2" /><path d="M2.5 10h19M6 15h4" /></svg>;
export const PlaneIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><path d="M2 13.5 22 6l-5.5 13.5-3.5-5-5.5 3 1-5.5-6.5-1.5Z" /></svg>;
export const PlayIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><path d="M7 4v16l13-8L7 4Z" /></svg>;
export const InjuryIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 8v8M8 12h8" /></svg>;
export const CardRedIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><rect x="7" y="3.5" width="10" height="17" rx="1.5" fill="currentColor" stroke="none" /></svg>;
export const QuestionIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01" /></svg>;
export const UserIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>;
export const ExternalIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>;
export const NewsIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><path d="M5 4h12a1 1 0 0 1 1 1v14a1 1 0 0 0 1 1H6a2 2 0 0 1-2-2V5a1 1 0 0 1 1-1Z" /><path d="M18 8h2a1 1 0 0 1 1 1v9a2 2 0 0 1-2 2M8 8h6M8 12h6M8 16h4" /></svg>;
export const LogOutIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></svg>;

/* Social */
export const XSocial = ({ size, ...p }: P) => <svg {...base(size, p)}><path d="M4 4l16 16M20 4 4 20" /></svg>;
export const InstagramIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r=".8" fill="currentColor" /></svg>;
export const YoutubeIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><rect x="2.5" y="5.5" width="19" height="13" rx="4" /><path d="m10 9 5 3-5 3V9Z" /></svg>;
export const TiktokIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5M14 3c.5 2.5 2.5 4.5 5 4.5" /></svg>;
export const LinkedinIcon = ({ size, ...p }: P) => <svg {...base(size, p)}><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M8 10v7M8 7v.01M12 17v-4a2 2 0 0 1 4 0v4M12 10v7" /></svg>;

/* Sport glyphs (original line art) */
export function SportGlyph({ sport, size = 22, ...p }: P & { sport: SportId }) {
  switch (sport) {
    case "football":
      return <svg {...base(size, p)}><circle cx="12" cy="12" r="9" /><path d="m12 7.5 3.8 2.8-1.5 4.4H9.7L8.2 10.3 12 7.5Z" /><path d="M12 3v4.5M20.6 9.5l-4.8.8M17.4 19.3l-3.1-4.6M6.6 19.3l3.1-4.6M3.4 9.5l4.8.8" /></svg>;
    case "basketball":
      return <svg {...base(size, p)}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3v18" /><path d="M5.6 5.6c2.6 2.6 2.6 10.2 0 12.8M18.4 5.6c-2.6 2.6-2.6 10.2 0 12.8" /></svg>;
    case "tennis":
      return <svg {...base(size, p)}><circle cx="12" cy="12" r="9" /><path d="M5.2 5.8c3.4 3.2 3.4 9.2 0 12.4M18.8 5.8c-3.4 3.2-3.4 9.2 0 12.4" /></svg>;
    case "golf":
      return <svg {...base(size, p)}><path d="M9 21V3l8 3.5L9 10" /><ellipse cx="11" cy="20.5" rx="7" ry="1.5" /></svg>;
  }
}
