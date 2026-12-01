interface HeaderTitleProps {
  boardTitle: string | null;
}

/** Título del board. */
export function HeaderTitle({ boardTitle }: HeaderTitleProps) {
  return (
    <h2 className="text-[32px] font-bold leading-none tracking-tight text-on-surface">
      {boardTitle ?? 'Cargando…'}
    </h2>
  );
}
