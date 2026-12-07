import { z } from "zod";

const SyncChangeValidator = z.object({
    entity: z.enum([
        "category",
        "financial_transaction",
        "product",
        "stock_movement",
    ]),

    operation: z.enum(["upsert"]),

    uuid: z.string().uuid(),

    updatedAt: z.string().datetime(),

    data: z.record(z.string(), z.unknown()),
});

export const SyncValidator = z.object({
    changes: z.array(SyncChangeValidator).min(1).max(100),
});
