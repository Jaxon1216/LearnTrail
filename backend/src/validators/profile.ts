import { z } from "zod";

// 个人信息卡的更新校验。schema 里这些字段都是 String?（可空），
// 但 contactType 在需求里明确只有 4 种，所以在 zod 层用 enum 收敛取值。

// 联系方式类型：微信/QQ/GitHub/邮箱。和产品需求 4.1 对齐。
const contactTypeEnum = z.enum(["wx", "qq", "github", "email"]);

export const updateProfileSchema = z
  .object({
    // 姓名沿用注册时的规则：1-20 字，trim 后不能为空。
    name: z.string().trim().min(1, "昵称不能为空").max(20, "昵称最多 20 个字符"),
    // 下面几个都可选、可清空（nullable）。学历。
    education: z.string().trim().max(50, "学历最多 50 个字符").nullable().optional(),
    // 一句话简介。
    bio: z.string().trim().max(100, "简介最多 100 个字符").nullable().optional(),
    // 联系方式类型和值。
    contactType: contactTypeEnum.nullable().optional(),
    contactValue: z.string().trim().max(100).nullable().optional()
  })
  // 常考/重要：refine 做“联合校验”——联系方式类型和值要么都填，要么都不填，
  // 避免出现“有类型没值”或“有值不知道是什么类型”的脏数据。
  .refine(
    (data) => {
      const hasType = data.contactType != null && data.contactType !== undefined;
      const hasValue =
        data.contactValue != null &&
        data.contactValue !== undefined &&
        data.contactValue !== "";
      // 两个都为真或都为假才通过（逻辑同或）。
      return hasType === hasValue;
    },
    { message: "联系方式类型和内容需要同时填写", path: ["contactValue"] }
  );

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
