import { LogoMark } from "./LogoMark";
import { QuickActions } from "./QuickActions";

export function WelcomeScreen({
  onSelectPrompt,
}: {
  onSelectPrompt: (prompt: string) => void;
}) {
  return (
    <div className="welcome-screen flex flex-1 flex-col items-center justify-center gap-8 overflow-y-auto px-6 py-8 text-center">
      <LogoMark />
      <div className="flex max-w-[360px] flex-col gap-2.5">
        <div>
          <h2 className="text-xl font-medium tracking-tight text-muted-foreground">
            Hi there,
          </h2>
          <h3 className="text-lg font-medium">Welcome back. How can I help?</h3>
        </div>
        <p className="text-sm text-muted-foreground">
          Choose a prompt or ask about the current page, selected text, or anything else.
        </p>
      </div>
      <QuickActions onSelectPrompt={onSelectPrompt} />
    </div>
  );
}
