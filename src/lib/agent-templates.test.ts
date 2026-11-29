import {describe,expect,it} from "vitest";

import {AGENT_TEMPLATES,createAgentInputFromTemplate,createAgentCloneInput} from "@/lib/agent-templates";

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

  it("clones the editable instructions and runtime settings without runtime identity",()=>{
    const source={
      id:"agent-original",name:"QA Agent",description:"Regression checks",systemPrompt:"Review every change.",
      modelId:"provider/model",temperature:0.1,maxTokens:6144,timeoutSecs:600,maxIterations:7,budgetUsd:1.5,status:"running",
    };
    expect(createAgentCloneInput(source)).toEqual({
      name:"QA Agent (copie)",description:source.description,systemPrompt:source.systemPrompt,
      modelId:source.modelId,temperature:source.temperature,maxTokens:source.maxTokens,
      timeoutSecs:source.timeoutSecs,maxIterations:source.maxIterations,budgetUsd:source.budgetUsd,
    });
  });

  it("keeps a cloned name within the backend validation limit",()=>{
    const source={id:"a",name:"x".repeat(120),description:"",systemPrompt:"",modelId:"m",temperature:0.5,maxTokens:10,timeoutSecs:10,maxIterations:1,budgetUsd:0,status:"idle"};
    expect(new TextEncoder().encode(createAgentCloneInput(source).name).length).toBeLessThanOrEqual(120);
  });

  it("keeps Unicode clone names within the UTF-8 byte limit",()=>{
    const source={id:"a",name:"😀".repeat(30),description:"",systemPrompt:"",modelId:"m",temperature:0.5,maxTokens:10,timeoutSecs:10,maxIterations:1,budgetUsd:0,status:"idle"};
    expect(new TextEncoder().encode(createAgentCloneInput(source).name).length).toBeLessThanOrEqual(120);
  });
});
