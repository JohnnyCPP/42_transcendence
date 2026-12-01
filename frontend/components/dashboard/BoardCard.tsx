import Link from 'next/link';
import { BoardCardProps } from './dashboard.types';

function BoardCardContent({
  title,
  updatedText,
  label,
  labelClassName,
}: Omit<BoardCardProps, 'href' | 'className'>) {
  return (
    <div className="p-4">
      <span
        className={`${labelClassName} mb-2 inline-block rounded px-2 py-1 text-[10px] font-semibold uppercase shadow-xs`}
      >
        {label}
      </span>
      <h4 className="mb-1 text-[16px] font-semibold text-on-surface transition-colors group-hover:text-primary">
        {title}
      </h4>
      <p className="flex items-center gap-1 text-[12px] text-on-surface-variant">
        <span className="material-symbols-outlined text-[14px]">update</span>
        {updatedText}
      </p>
    </div>
  );
}

export function BoardCard({ href, className, ...contentProps }: BoardCardProps) {
  const cardClassName = `group block bg-surface-container-lowest rounded-xl border border-surface-container-highest overflow-hidden hover:shadow-lg transition-all duration-300 hover:border-primary/30 ${className ?? ''}`;

  if (href) {
    return (
      <Link href={href} className={cardClassName}>
        <BoardCardContent {...contentProps} />
      </Link>
    );
  }

  return (
    <div className={`${cardClassName} cursor-pointer`}>
      <BoardCardContent {...contentProps} />
    </div>
  );
}
