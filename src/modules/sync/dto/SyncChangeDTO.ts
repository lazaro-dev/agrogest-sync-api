export interface SyncChangeDTO {
    entity:
    | "category"
    | "financial_transaction"
    | "product"
    | "stock_movement";

    operation: "upsert";

    uuid: string;

    updatedAt: string;

    data: Record<string, unknown>;
}