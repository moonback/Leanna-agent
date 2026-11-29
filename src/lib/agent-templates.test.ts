import {describe,expect,it} from "vitest";

import {AGENT_TEMPLATES,createAgentInputFromTemplate} from "@/lib/agent-templates";

describe("specialized agent templates",()=>{
  it("provides the five expected ready-to-use profiles",()=>{
    expect(AGENT_TEMPLATES.map(template=>template.id)).toEqual([
      "development","research","qa","documentation","analysis",
    ]);
  });

  it("defines a usable prompt and valid runtime settings for every profile",()=>{
    for(const template of AGENT_TEMPLATES){
      expect(template.name.trim().length).toBeGreaterThan(0);
      expect(template.description.trim().length).toBeGreaterThan(0);
      expect(template.systemPrompt.trim().length).toBeGreaterThan(100);
      expect(template.temperature).toBeGreaterThanOrEqual(0);
      expect(template.temperature).toBeLessThanOrEqual(2);
      expect(template.maxTokens).toBeGreaterThan(0);
      expect(template.timeoutSecs).toBeGreaterThan(0);
      expect(template.maxIterations).toBeGreaterThan(0);
      expect(template.budgetUsd).toBeGreaterThanOrEqual(0);
    }
  });

  it("creates an editable agent draft with the selected model",()=>{
    const template=AGENT_TEMPLATES.find(item=>item.id==="qa")!;
    const draft=createAgentInputFromTemplate(template,"provider/model");
    expect(draft).toMatchObject({
      name:"QA / Tests",
      modelId:"provider/model",
      systemPrompt:template.systemPrompt,
      temperature:template.temperature,
      maxTokens:template.maxTokens,
      timeoutSecs:template.timeoutSecs,
      maxIterations:template.maxIterations,
      budgetUsd:template.budgetUsd,
    });
  });
});
