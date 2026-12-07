
import SyncRepositoryPrisma from "@/modules/sync/SyncRepositoryPrisma";
import SyncService from "@/modules/sync/SyncService";
import SyncController from "@/modules/sync/SyncController";
import { PrismaClientService } from "@/database/PrismaClient";

export const syncControllerFactory = (): SyncController => {

    const repository = new SyncRepositoryPrisma(PrismaClientService);

    const service = new SyncService(repository);

    return new SyncController(service);
}
