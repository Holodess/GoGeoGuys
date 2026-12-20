interface AvatarProps {
  name: string;
  color: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

const SIZE_MAP = {
  xs: 'w-5 h-5 text-[10px]',
  sm: 'w-7 h-7 text-[11px]',
  md: 'w-8 h-8 text-xs',
  lg: 'w-11 h-11 text-sm'
};

export function Avatar({ name, color, size = 'md' }: AvatarProps) {
  const clean = name.trim();
  const initials = clean ? clean.slice(0, 2).toUpperCase() : 'И';
  return (
    <div
      className={`${SIZE_MAP[size]} rounded-full flex items-center justify-center font-bold text-white shrink-0 select-none`}
      style={{ background: color }}
      title={name}
    >
      {initials}
    </div>
  );
}
