export function LogoMark() {
  return (
    <div className="surface-raised grid size-14 place-items-center rounded-[var(--surface-radius)]">
      <div className="agent-mark grid size-9 place-items-center rounded-[var(--control-radius)] bg-primary">
        <img src="/agent-chrome.svg" alt="Agent Chrome" className="size-6" />
      </div>
    </div>
  );
}
