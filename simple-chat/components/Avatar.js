"use client";

const PALETTES = [
  "bg-emerald-600 text-white",
  "bg-teal-600 text-white",
  "bg-cyan-600 text-white",
  "bg-sky-600 text-white",
  "bg-indigo-600 text-white",
  "bg-violet-600 text-white",
  "bg-amber-600 text-white",
  "bg-rose-600 text-white",
];

function getInitials(name, email) {
  const source = (name || email || "?").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function getColorClass(seed) {
  const str = String(seed || "simple");
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return PALETTES[Math.abs(hash) % PALETTES.length];
}

export default function Avatar({
  name,
  email,
  photoURL,
  uid,
  size = "md",
  showStatus = false,
  isOnline = false,
  className = "",
}) {
  const sizeMap = {
    sm: "h-9 w-9 text-xs",
    md: "h-11 w-11 text-sm",
    lg: "h-12 w-12 text-base",
    xl: "h-16 w-16 text-xl",
  };
  const dotMap = {
    sm: "h-2.5 w-2.5 border-[1.5px]",
    md: "h-3 w-3 border-2",
    lg: "h-3.5 w-3.5 border-2",
    xl: "h-4 w-4 border-2",
  };

  const sz = sizeMap[size] || sizeMap.md;
  const dot = dotMap[size] || dotMap.md;
  const initials = getInitials(name, email);
  const colorClass = getColorClass(uid || name || email);

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      {photoURL ? (
        <img
          src={photoURL}
          alt={name || "User avatar"}
          className={`${sz} rounded-full object-cover ring-1 ring-black/5`}
        />
      ) : (
        <div
          className={`${sz} ${colorClass} rounded-full flex items-center justify-center font-semibold select-none ring-1 ring-black/5`}
        >
          {initials}
        </div>
      )}
      {showStatus && (
        <span
          className={`${dot} absolute bottom-0 right-0 rounded-full border-white ${
            isOnline ? "bg-emerald-500" : "bg-slate-300"
          }`}
          title={isOnline ? "Online" : "Offline"}
        />
      )}
    </div>
  );
}
