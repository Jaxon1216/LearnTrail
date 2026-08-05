import { prisma } from "../lib/prisma.js";
import type { UpdateProfileInput } from "../validators/profile.js";

// 个人信息卡 service。归属天然满足：用的是登录态里的 userId，
// 不接受前端 body 传 userId，所以不存在“改别人资料”的可能。

// 返回给前端的完整个人信息（含 profile 字段，但仍剔除 password）。
export interface ProfileUser {
  id: string;
  email: string;
  name: string;
  education: string | null;
  bio: string | null;
  contactType: string | null;
  contactValue: string | null;
}

// 从 User 记录挑出可安全返回的字段。
function toProfileUser(user: {
  id: string;
  email: string;
  name: string;
  education: string | null;
  bio: string | null;
  contactType: string | null;
  contactValue: string | null;
}): ProfileUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    education: user.education,
    bio: user.bio,
    contactType: user.contactType,
    contactValue: user.contactValue
  };
}

// 更新个人信息卡。
export async function updateProfile(
  userId: string,
  input: UpdateProfileInput
): Promise<ProfileUser> {
  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      name: input.name,
      // ?? null：前端没传（undefined）时统一存 null，语义清晰、避免残留旧值。
      education: input.education ?? null,
      bio: input.bio ?? null,
      contactType: input.contactType ?? null,
      contactValue: input.contactValue ?? null
    }
  });
  return toProfileUser(user);
}
