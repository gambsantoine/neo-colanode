// Slim title bar of the tools that have no ribbon.
export const ToolTitleBar = ({ title }: { title: string }) => {
  return (
    <div className="flex h-7 shrink-0 items-center justify-center border-y border-input bg-muted/30 px-3 text-sm font-medium">
      <span className="truncate">{title}</span>
    </div>
  );
};
