import { cn } from "@/lib/cn";

type SplitPanelProps = {
  left: React.ReactNode;
  right: React.ReactNode;
  className?: string;
};

export function SplitPanel({ left, right, className }: SplitPanelProps) {
  return (
    <div
      className={cn(
        "flex h-screen w-full",
        "pt-[3.75rem]", // offset for fixed header
        className,
      )}
    >
      {/* Left panel — graph */}
      <div className="flex-1 relative overflow-hidden">
        {left}
      </div>

      {/* Right panel — chain viewer */}
      <div className="w-full max-w-[480px] flex-shrink-0 overflow-y-auto">
        {right}
      </div>
    </div>
  );
}
