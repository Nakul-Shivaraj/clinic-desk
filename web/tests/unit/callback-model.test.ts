import { describe, expect, it } from "vitest";
import { callbackProbabilities, classifyCallback, MODEL_CHECKS } from "@/lib/ml/callbackModel";

describe("call-back sorting model", () => {
  it("gives the same probabilities as the Python model it was trained in", () => {
    for (const check of MODEL_CHECKS) {
      const p = callbackProbabilities(check.text);
      check.probs.forEach((expected, i) => expect(p[i]).toBeCloseTo(expected, 4));
    }
  });

  it.each([
    ["Wants to ask the doctor about a medicine", "medical"],
    ["Lost my booking code", "records"],
    ["Please move my appointment to Monday", "change"],
    ["Very unhappy with the long wait", "complaint"],
  ])("sorts %j as %s", (text, category) => {
    expect(classifyCallback(text).category).toBe(category);
  });
});
