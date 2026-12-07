
import type { SyncChangeDTO } from "@/modules/sync/dto/SyncChangeDTO";
import type { SyncResultDTO } from "@/modules/sync/dto/SyncResultDTO";

export default interface SyncRepository {
    pushChange(
        userUuid: string,
        change: SyncChangeDTO
    ): Promise<SyncResultDTO>;

    pull(
        userUuid: string,
        cursor: number,
        limit: number
    ): Promise<{
        changes: Array<{
            id: number;
            entity: string;
            uuid: string;
            operation: string;
            data: Record<string, unknown>;
            createdAt: Date;
        }>;
        nextCursor: number;
        hasMore: boolean;
    }>;
}
