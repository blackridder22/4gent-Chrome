export type AgentSkillName = "browser-control";

export type AgentSkillMetadata = {
  name: AgentSkillName;
  description: string;
};

export const agentSkills: AgentSkillMetadata[] = [
  {
    name: "browser-control",
    description:
      "Workflow instructions for controlling the user's real browser with Chrome tools.",
  },
];

const skillBodies: Record<AgentSkillName, string> = {
  "browser-control": [
    "# Browser Control Skill",
    "",
    "Use this skill before controlling the user's real browser.",
    "",
    "## Workflow",
    "- Observe first: call list_pages if the target tab is unclear, otherwise call take_snapshot on the selected page.",
    "- Prefer composite tools: use openAndSnapshot, clickAndSnapshot, and fillAndSnapshot when possible because they verify the page after the action.",
    "- For UID actions, use only UIDs from the latest take_snapshot result and pass that exact snapshotId.",
    "- If a tool reports a stale snapshotId, missing UID, page URL change, timeout, or unsupported action, recover with a fresh take_snapshot before the next page action.",
    "- Use fillAndSnapshot or fill for inputs and textareas. Use press_key only for submit keys, shortcuts, or focus navigation.",
    "- If press_key or type_text targets an element, pass snapshotId and uid so the tool can focus it first.",
    "- Avoid initScript unless the tool explicitly supports it. If unsupported, continue with ordinary navigation and snapshots.",
    "- Use wait_for only after a concrete action and only for exact visible text. If it times out, take_snapshot rather than repeating the same wait.",
    "- Verify the result before answering. Never claim a browser action worked unless a tool result or snapshot confirms it.",
    "",
    "## Recovery Rules",
    "- Stale or missing snapshot: take_snapshot again.",
    "- No focused element: use fill/fillAndSnapshot with a UID, or pass snapshotId and uid to press_key/type_text.",
    "- Element cannot be filled: take_snapshot and choose a textbox/input/contenteditable UID, or click the field then use type_text with snapshotId and uid.",
    "- Tool denied or Chrome tools disabled: explain the blocker and do not pretend to control the browser.",
  ].join("\n"),
};

export function getAgentSkill(name: string) {
  const normalizedName = name.trim().toLowerCase();
  const skill = agentSkills.find((item) => item.name === normalizedName);

  if (!skill) {
    return undefined;
  }

  return {
    ...skill,
    content: skillBodies[skill.name],
  };
}
