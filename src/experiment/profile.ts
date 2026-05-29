import type { Gender, ParticipantProfile } from "./types.js";

const GENDERS: Gender[] = ["男", "女"];

export interface ProfileValidationResult {
  ok: boolean;
  errors: Record<string, string>;
  profile?: ParticipantProfile;
}

export function validateParticipantProfile(input: Record<string, unknown>): ProfileValidationResult {
  const errors: Record<string, string> = {};
  const nickname = typeof input.nickname === "string" ? input.nickname.trim() : "";
  const gender = input.gender;
  const age = typeof input.age === "number" ? input.age : Number(input.age);
  const major = typeof input.major === "string" ? input.major.trim() : "";

  if (!nickname) errors.nickname = "请填写昵称";
  if (!GENDERS.includes(gender as Gender)) errors.gender = "请选择性别";
  if (!Number.isInteger(age) || age < 16 || age > 80) errors.age = "请填写有效年龄";
  if (!major) errors.major = "请填写专业";

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, errors, profile: { nickname, gender: gender as Gender, age, major } };
}
