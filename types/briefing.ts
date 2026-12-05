/**
 * 가상 시장 브리핑 (SPEC 5장 "오늘의 시장 한 줄 브리핑").
 * 화면에는 반드시 "가상 시장 브리핑" 라벨을 붙인다.
 */
import { z } from "zod";

export const BriefingCategorySchema = z.enum(["market", "rate", "industry", "global", "learning"]);

export const BriefingSchema = z.object({
  id: z.string().min(1),
  category: BriefingCategorySchema,
  text: z.string().min(1).max(80),
});

export const BriefingListSchema = z
  .array(BriefingSchema)
  .min(1)
  .refine((list) => new Set(list.map((b) => b.id)).size === list.length, "브리핑 ID가 겹쳐요");

export type BriefingCategory = z.infer<typeof BriefingCategorySchema>;
export type Briefing = z.infer<typeof BriefingSchema>;
