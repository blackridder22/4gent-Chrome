import { LogoMark } from "./LogoMark";
import { QuickActions } from "./QuickActions";

export function WelcomeScreen({
  onSelectPrompt,
}: {
  onSelectPrompt: (prompt: string) => void;
}) {
  return (
    <div className="welcome-screen flex flex-1 flex-col items-center justify-center gap-7 overflow-y-auto px-6 py-8 text-center">
      <div className="welcome-console flex w-full max-w-[22rem] flex-col items-center gap-5 px-4 py-5">
        <LogoMark />
        <div className="flex max-w-[320px] flex-col gap-1.5">
          <h2 className="text-[20px] font-semibold leading-tight">
            Agent console ready.
          </h2>
          <h3 className="text-xs font-medium text-muted-foreground">
            What should we run?
          </h3>
        </div>
        <QuickActions onSelectPrompt={onSelectPrompt} />
      </div>
    </div>
  );
}
