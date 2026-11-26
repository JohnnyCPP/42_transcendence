type UserAvatarProps = {
  username: string;
  displayName?: string;
  avatarUrl?: string | null;
  className: string;
};

export function UserAvatar({ username, displayName, avatarUrl, className }: UserAvatarProps) {
  const initials = Array.from(username || displayName || '?').slice(0, 2).join('').toUpperCase();
  let hue = 0;
  for (const character of username) {
    hue = (hue * 31 + (character.codePointAt(0) ?? 0)) % 360;
  }

  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-outline-variant font-semibold ${className}`}
      aria-hidden={!avatarUrl}
      style={avatarUrl ? undefined : { backgroundColor: `hsl(${hue} 62% 87%)`, color: `hsl(${hue} 60% 22%)` }}
    >
      {avatarUrl ? (
        // The backend serves avatars under opaque, immutable URLs.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={avatarUrl} alt={`Avatar de ${displayName || username}`} className="h-full w-full object-cover" />
      ) : initials}
    </span>
  );
}
