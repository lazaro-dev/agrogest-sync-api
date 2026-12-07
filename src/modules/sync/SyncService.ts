
import type SyncRepository from "@/modules/sync/SyncRepository";
import type { SyncChangeDTO } from "@/modules/sync/dto/SyncChangeDTO";

export default class SyncService {
    constructor(
        private readonly syncRepository: SyncRepository
    ) { }

    async push(
        userUuid: string,
        changes: SyncChangeDTO[]
    ) {
        const results = [];

        for (const change of changes) {

            const result = await this.syncRepository.pushChange(
                userUuid,
                change
            );

            results.push(result);
        }

        return {
            results,
        };
    }

    async pull(
        userUuid: string,
        cursor: number,
        limit: number
    ) {
        return this.syncRepository.pull(
            userUuid,
            cursor,
            limit
        );
    }
}
