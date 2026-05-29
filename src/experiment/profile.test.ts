import { describe, expect, it } from "vitest";
import { validateParticipantProfile } from "./profile.js";

describe("participant profile validation", () => {
  it("accepts required nickname, gender, age, and major", () => {
    const result = validateParticipantProfile({ nickname: "小王", gender: "男", age: "22", major: "心理学" });
    expect(result.ok).toBe(true);
    expect(result.profile).toMatchObject({ nickname: "小王", gender: "男", age: 22, major: "心理学" });
  });

  it("rejects missing fields and non-binary gender options", () => {
    const result = validateParticipantProfile({ nickname: "", gender: "其他", age: 8, major: "" });
    expect(result.ok).toBe(false);
    expect(Object.keys(result.errors)).toEqual(["nickname", "gender", "age", "major"]);
  });
});
