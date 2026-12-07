import type { SyncChangeDTO } from "@/modules/sync/dto/SyncChangeDTO";

export interface SyncRequestDTO {
    changes: SyncChangeDTO[];
}