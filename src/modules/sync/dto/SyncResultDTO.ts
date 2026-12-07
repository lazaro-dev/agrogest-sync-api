export type SyncResultStatus = "synced" | "conflict" | "rejected";

// synced: alteração aceita.
// conflict: servidor possui uma versão mais recente.
// rejected: alteração não pôde ser aceita, por exemplo, por estoque insuficiente.

export interface SyncResultDTO {
    entity: string;
    uuid: string;
    status: SyncResultStatus;
    serverData?: Record<string, unknown>;
    reason?: string;
    message?: string;
    synchronizedAt?: string;
}