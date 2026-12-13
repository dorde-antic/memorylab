import source from "../../ROADMAP.md?raw";

export function readRoadmap(markdown: string) {
  const sections = markdown.split(/^## /m).slice(1);
  if (!sections.length) throw new Error("Missing roadmap milestones");
  return sections.map((section, index) => {
    const heading = /^(M\d+) — (.+)$/m.exec(section);
    const status = /^- \*\*Status\*\* (.+)$/m.exec(section)?.[1];
    const objective = /^- \*\*Objective\*\* (.+)$/m.exec(section)?.[1];
    const title = heading?.[2];
    const id = heading?.[1];
    if (!title || id !== "M" + index || !status || !objective)
      throw new Error(
        "Check roadmap heading, status and objective for M" + index,
      );
    return { id, title, status, objective };
  });
}
export const milestones = readRoadmap(source);
