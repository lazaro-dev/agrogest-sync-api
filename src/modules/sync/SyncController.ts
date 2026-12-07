
import type { Request, Response } from "express";

import SyncService from "@/modules/sync/SyncService";
import { SyncRequestDTO } from "./dto/SyncRequestDTO";

export default class SyncController {
    constructor(
        private readonly syncService: SyncService
    ) { }

    push = async (req: Request, res: Response) => {
        const userUuid = req.user?.uuid;

        if (!userUuid) {
            return res.status(401).json({
                message: "Usuário não autenticado.",
            });
        }

        const dto: SyncRequestDTO = {
            changes: req.body.changes
        };

        const result = await this.syncService.push(
            userUuid,
            dto.changes
        );

        return res.status(200).json(result);
    };

    pull = async (req: Request, res: Response) => {
        const userUuid = req.user?.uuid;

        if (!userUuid) {
            return res.status(401).json({
                message: "Usuário não autenticado.",
            });
        }

        const cursor = Number(req.query.cursor ?? 0);
        const limit = Number(req.query.limit ?? 100);

        if (
            !Number.isInteger(cursor) ||
            cursor < 0 ||
            !Number.isInteger(limit) ||
            limit < 1 ||
            limit > 100
        ) {
            return res.status(400).json({
                message: "Parâmetros de paginação inválidos.",
            });
        }

        const result = await this.syncService.pull(
            userUuid,
            cursor,
            limit
        );

        return res.status(200).json(result);
    };
}
