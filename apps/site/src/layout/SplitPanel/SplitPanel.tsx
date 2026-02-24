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
        // Keep the split region fully within viewport under the fixed header.
        "mt-[3.75rem] flex h-[calc(100svh-3.75rem)] w-full flex-col md:flex-row",
        className,
      )}
    >
      {/* Left panel — graph */}
      <div className="relative h-[30svh] min-h-[220px] overflow-hidden md:h-auto md:flex-1">
        {left}
      </div>

      {/* Right panel — chain viewer */}
      <div className="min-h-0 flex-1 overflow-hidden md:w-full md:max-w-[480px] md:flex-shrink-0">
        {right}
      </div>
    </div>
  );
}
