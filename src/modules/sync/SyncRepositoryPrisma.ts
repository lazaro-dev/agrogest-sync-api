
import type SyncRepository from "@/modules/sync/SyncRepository";
import type { SyncChangeDTO } from "@/modules/sync/dto/SyncChangeDTO";
import type { SyncResultDTO } from "@/modules/sync/dto/SyncResultDTO";
import type { PrismaClient } from "@prisma/client";

export default class SyncRepositoryPrisma implements SyncRepository {
    constructor(private readonly prisma: PrismaClient) { }

    private stockMovementQueue: Promise<void> = Promise.resolve();

    //Isso garante que duas operações de estoque não sejam processadas simultaneamente por essa instância da API
    private async withStockMovementLock<T>(
        callback: () => Promise<T>
    ): Promise<T> {
        const previous = this.stockMovementQueue;

        let release!: () => void;

        this.stockMovementQueue = new Promise<void>((resolve) => {
            release = resolve;
        });

        await previous;

        try {
            return await callback();
        } finally {
            release();
        }
    }

    private async pushStockMovement(
        userUuid: string,
        change: SyncChangeDTO
    ): Promise<SyncResultDTO> {
        const data = change.data;

        const productUuid = data.productUuid;
        const type = data.type;
        const quantity = data.quantity;
        const description = data.description;
        const date = data.date;
        const deletedAt = data.deletedAt;

        if (
            typeof productUuid !== "string" ||
            !productUuid ||
            !["entry", "exit"].includes(type as string) ||
            typeof quantity !== "number" ||
            !Number.isFinite(quantity) ||
            quantity <= 0 ||
            (
                description !== null &&
                description !== undefined &&
                typeof description !== "string"
            ) ||
            typeof date !== "string" ||
            (deletedAt !== null && deletedAt !== undefined)
        ) {
            return {
                entity: change.entity,
                uuid: change.uuid,
                status: "rejected",
                reason: "invalid_data",
                message: "Dados da movimentação de estoque inválidos.",
            };
        }

        const movementType = type as string;
        const movementProductUuid = productUuid;
        const movementQuantity = quantity;
        const movementDescription = description ?? null;

        const incomingUpdatedAt = new Date(change.updatedAt);
        const incomingDate = new Date(date);

        const createdAt = new Date(
            typeof data.createdAt === "string"
                ? data.createdAt
                : change.updatedAt
        );

        if (
            Number.isNaN(incomingUpdatedAt.getTime()) ||
            Number.isNaN(incomingDate.getTime()) ||
            Number.isNaN(createdAt.getTime())
        ) {
            return {
                entity: change.entity,
                uuid: change.uuid,
                status: "rejected",
                reason: "invalid_date",
                message: "Data inválida.",
            };
        }

        return this.withStockMovementLock(async () => {
            return this.prisma.$transaction(async (transaction) => {
                const existingMovement =
                    await transaction.stockMovement.findUnique({
                        where: {
                            uuid: change.uuid,
                        },
                    });

                if (
                    existingMovement &&
                    existingMovement.userUuid !== userUuid
                ) {
                    return {
                        entity: change.entity,
                        uuid: change.uuid,
                        status: "rejected",
                        reason: "ownership_conflict",
                        message: "A movimentação não pertence ao usuário autenticado.",
                    };
                }

                // Uma movimentação já aceita é imutável.
                if (existingMovement) {
                    const serverData = {
                        uuid: existingMovement.uuid,
                        productUuid: existingMovement.productUuid,
                        type: existingMovement.type,
                        quantity: existingMovement.quantity,
                        description: existingMovement.description,
                        date: existingMovement.date.toISOString(),
                        userUuid: existingMovement.userUuid,
                        createdAt: existingMovement.createdAt.toISOString(),
                        updatedAt: existingMovement.updatedAt.toISOString(),
                        deletedAt:
                            existingMovement.deletedAt?.toISOString() ?? null,
                    };

                    const isSameData =
                        existingMovement.productUuid === movementProductUuid &&
                        existingMovement.type === movementType &&
                        existingMovement.quantity === movementQuantity &&
                        existingMovement.description === movementDescription &&
                        existingMovement.date.getTime() === incomingDate.getTime() &&
                        existingMovement.updatedAt.getTime() ===
                        incomingUpdatedAt.getTime() &&
                        existingMovement.deletedAt === null;

                    return isSameData
                        ? {
                            entity: change.entity,
                            uuid: change.uuid,
                            status: "synced",
                            synchronizedAt: new Date().toISOString(),
                        }
                        : {
                            entity: change.entity,
                            uuid: change.uuid,
                            status: "rejected",
                            reason: "immutable_movement",
                            message:
                                "Uma movimentação já sincronizada não pode ser alterada ou excluída.",
                            serverData,
                        };
                }

                // Verifica se o produto pertence ao usuário e está ativo.
                const product = await transaction.product.findFirst({
                    where: {
                        uuid: movementProductUuid,
                        userUuid,
                        deletedAt: null,
                    },
                });

                if (!product) {
                    return {
                        entity: change.entity,
                        uuid: change.uuid,
                        status: "rejected",
                        reason: "invalid_product",
                        message:
                            "Produto inexistente, excluído ou pertencente a outro usuário.",
                    };
                }

                // Recupera as movimentações válidas do produto.
                const movements = await transaction.stockMovement.findMany({
                    where: {
                        productUuid: movementProductUuid,
                        userUuid,
                        deletedAt: null,
                    },
                    select: {
                        type: true,
                        quantity: true,
                    },
                });

                const balance = movements.reduce((total, movement) => {
                    return movement.type === "entry"
                        ? total + movement.quantity
                        : total - movement.quantity;
                }, 0);
                
                // Impede que o estoque fique negativo.
                if (
                    movementType === "exit" &&
                    movementQuantity > balance + 0.000000001
                ) {
                    return {
                        entity: change.entity,
                        uuid: change.uuid,
                        status: "rejected",
                        reason: "insufficient_stock",
                        message: "Saldo insuficiente para realizar esta saída.",
                    };
                }

                const savedMovement =
                    await transaction.stockMovement.create({
                        data: {
                            uuid: change.uuid,
                            productUuid: movementProductUuid,
                            type: movementType,
                            quantity: movementQuantity,
                            description: movementDescription,
                            date: incomingDate,
                            userUuid,
                            createdAt,
                            updatedAt: incomingUpdatedAt,
                            deletedAt: null,
                        },
                    });

                const eventData = {
                    uuid: savedMovement.uuid,
                    productUuid: savedMovement.productUuid,
                    type: savedMovement.type,
                    quantity: savedMovement.quantity,
                    description: savedMovement.description,
                    date: savedMovement.date.toISOString(),
                    userUuid: savedMovement.userUuid,
                    createdAt: savedMovement.createdAt.toISOString(),
                    updatedAt: savedMovement.updatedAt.toISOString(),
                    deletedAt: null,
                };

                await transaction.syncEvent.create({
                    data: {
                        userUuid,
                        entity: "stock_movement",
                        recordUuid: savedMovement.uuid,
                        operation: "upsert",
                        data: JSON.stringify(eventData),
                    },
                });

                return {
                    entity: change.entity,
                    uuid: change.uuid,
                    status: "synced",
                    synchronizedAt: new Date().toISOString(),
                };
            });
        });
    }


    async pushChange(
        userUuid: string,
        change: SyncChangeDTO
    ): Promise<SyncResultDTO> {
        switch (change.entity) {
            case "category":
                return this.pushCategory(userUuid, change);
            case "financial_transaction":
                return this.pushFinancialTransaction(userUuid, change);
            case "product":
                return this.pushProduct(userUuid, change);
            case "stock_movement":
                return this.pushStockMovement(userUuid, change);
        }
    }

    async pull(
        userUuid: string,
        cursor: number,
        limit: number
    ) {
        const events = await this.prisma.syncEvent.findMany({
            where: {
                userUuid,
                id: {
                    gt: cursor,
                },
            },
            orderBy: {
                id: "asc",
            },
            take: limit + 1,
        });

        const hasMore = events.length > limit;
        const page = events.slice(0, limit);

        return {
            changes: page.map((event) => ({
                id: event.id,
                entity: event.entity,
                uuid: event.recordUuid,
                operation: event.operation,
                data: JSON.parse(event.data) as Record<string, unknown>,
                createdAt: event.createdAt,
            })),
            nextCursor: page.length > 0
                ? page[page.length - 1].id
                : cursor,
            hasMore,
        };
    }



    private async pushCategory(
        userUuid: string,
        change: SyncChangeDTO
    ): Promise<SyncResultDTO> {
        const data = change.data;

        const name = data.name as string;
        const type = data.type as string;
        const deletedAt = data.deletedAt;

        if (
            typeof name !== "string" ||
            !["income", "expense"].includes(type as string) ||
            (
                deletedAt !== null &&
                deletedAt !== undefined &&
                typeof deletedAt !== "string"
            )
        ) {
            return {
                entity: change.entity,
                uuid: change.uuid,
                status: "rejected",
                reason: "invalid_data",
                message: "Dados da categoria inválidos.",
            };
        }

        const incomingUpdatedAt = new Date(change.updatedAt);
        const incomingDeletedAt = deletedAt
            ? new Date(deletedAt)
            : null;

        if (
            Number.isNaN(incomingUpdatedAt.getTime()) ||
            (
                incomingDeletedAt &&
                Number.isNaN(incomingDeletedAt.getTime())
            )
        ) {
            return {
                entity: change.entity,
                uuid: change.uuid,
                status: "rejected",
                reason: "invalid_date",
                message: "Data inválida.",
            };
        }

        return this.prisma.$transaction(async (transaction) => {
            const category = await transaction.category.findUnique({
                where: {
                    uuid: change.uuid,
                },
            });

            if (category && category.userUuid !== userUuid) {
                return {
                    entity: change.entity,
                    uuid: change.uuid,
                    status: "rejected",
                    reason: "ownership_conflict",
                    message: "A categoria não pertence ao usuário autenticado.",
                };
            }

            if (category) {
                const serverData = {
                    uuid: category.uuid,
                    name: category.name,
                    type: category.type,
                    userUuid: category.userUuid,
                    createdAt: category.createdAt.toISOString(),
                    updatedAt: category.updatedAt.toISOString(),
                    deletedAt: category.deletedAt?.toISOString() ?? null,
                };

                if (incomingUpdatedAt < category.updatedAt) {
                    return {
                        entity: change.entity,
                        uuid: change.uuid,
                        status: "conflict",
                        serverData,
                    };
                }

                if (incomingUpdatedAt.getTime() === category.updatedAt.getTime()) {
                    const isSameData =
                        category.name === name &&
                        category.type === type &&
                        category.deletedAt?.getTime() ===
                        incomingDeletedAt?.getTime();

                    return isSameData
                        ? {
                            entity: change.entity,
                            uuid: change.uuid,
                            status: "synced",
                            synchronizedAt: new Date().toISOString(),
                        }
                        : {
                            entity: change.entity,
                            uuid: change.uuid,
                            status: "conflict",
                            serverData,
                        };
                }
            }

            const savedCategory = category
                ? await transaction.category.update({
                    where: {
                        uuid: change.uuid,
                    },
                    data: {
                        name,
                        type,
                        updatedAt: incomingUpdatedAt,
                        deletedAt: incomingDeletedAt,
                    },
                })
                : await transaction.category.create({
                    data: {
                        uuid: change.uuid,
                        name,
                        type,
                        userUuid,
                        createdAt: new Date(
                            typeof data.createdAt === "string"
                                ? data.createdAt
                                : change.updatedAt
                        ),
                        updatedAt: incomingUpdatedAt,
                        deletedAt: incomingDeletedAt,
                    },
                });

            const eventData = {
                uuid: savedCategory.uuid,
                name: savedCategory.name,
                type: savedCategory.type,
                userUuid: savedCategory.userUuid,
                createdAt: savedCategory.createdAt.toISOString(),
                updatedAt: savedCategory.updatedAt.toISOString(),
                deletedAt: savedCategory.deletedAt?.toISOString() ?? null,
            };

            await transaction.syncEvent.create({
                data: {
                    userUuid,
                    entity: "category",
                    recordUuid: savedCategory.uuid,
                    operation: "upsert",
                    data: JSON.stringify(eventData),
                },
            });

            return {
                entity: change.entity,
                uuid: change.uuid,
                status: "synced",
                synchronizedAt: new Date().toISOString(),
            };
        });
    }



    private async pushProduct(
        userUuid: string,
        change: SyncChangeDTO
    ): Promise<SyncResultDTO> {
        const data = change.data;

        const name = data.name;
        const description = data.description;
        const unit = data.unit;
        const deletedAt = data.deletedAt;

        if (
            typeof name !== "string" ||
            name.trim().length === 0 ||
            typeof unit !== "string" ||
            unit.trim().length === 0 ||
            (
                description !== null &&
                description !== undefined &&
                typeof description !== "string"
            ) ||
            (
                deletedAt !== null &&
                deletedAt !== undefined &&
                typeof deletedAt !== "string"
            )
        ) {
            return {
                entity: change.entity,
                uuid: change.uuid,
                status: "rejected",
                reason: "invalid_data",
                message: "Dados do produto inválidos.",
            };
        }

        const productName = name;
        const productDescription = description ?? null;
        const productUnit = unit;

        const incomingUpdatedAt = new Date(change.updatedAt);
        const incomingDeletedAt = deletedAt
            ? new Date(deletedAt)
            : null;

        if (
            Number.isNaN(incomingUpdatedAt.getTime()) ||
            (
                incomingDeletedAt &&
                Number.isNaN(incomingDeletedAt.getTime())
            )
        ) {
            return {
                entity: change.entity,
                uuid: change.uuid,
                status: "rejected",
                reason: "invalid_date",
                message: "Data inválida.",
            };
        }

        return this.prisma.$transaction(async (transaction) => {
            const product = await transaction.product.findUnique({
                where: {
                    uuid: change.uuid,
                },
            });

            if (product && product.userUuid !== userUuid) {
                return {
                    entity: change.entity,
                    uuid: change.uuid,
                    status: "rejected",
                    reason: "ownership_conflict",
                    message: "O produto não pertence ao usuário autenticado.",
                };
            }

            if (product) {
                const serverData = {
                    uuid: product.uuid,
                    name: product.name,
                    description: product.description,
                    unit: product.unit,
                    userUuid: product.userUuid,
                    createdAt: product.createdAt.toISOString(),
                    updatedAt: product.updatedAt.toISOString(),
                    deletedAt: product.deletedAt?.toISOString() ?? null,
                };

                if (incomingUpdatedAt < product.updatedAt) {
                    return {
                        entity: change.entity,
                        uuid: change.uuid,
                        status: "conflict",
                        serverData,
                    };
                }

                if (incomingUpdatedAt.getTime() === product.updatedAt.getTime()) {
                    const isSameData =
                        product.name === productName &&
                        product.description === productDescription &&
                        product.unit === productUnit &&
                        product.deletedAt?.getTime() ===
                        incomingDeletedAt?.getTime();

                    return isSameData
                        ? {
                            entity: change.entity,
                            uuid: change.uuid,
                            status: "synced",
                            synchronizedAt: new Date().toISOString(),
                        }
                        : {
                            entity: change.entity,
                            uuid: change.uuid,
                            status: "conflict",
                            serverData,
                        };
                }
            }

            const createdAt = new Date(
                typeof data.createdAt === "string"
                    ? data.createdAt
                    : change.updatedAt
            );

            if (Number.isNaN(createdAt.getTime())) {
                return {
                    entity: change.entity,
                    uuid: change.uuid,
                    status: "rejected",
                    reason: "invalid_date",
                    message: "Data de criação inválida.",
                };
            }

            const savedProduct = product
                ? await transaction.product.update({
                    where: {
                        uuid: change.uuid,
                    },
                    data: {
                        name: productName,
                        description: productDescription,
                        unit: productUnit,
                        updatedAt: incomingUpdatedAt,
                        deletedAt: incomingDeletedAt,
                    },
                })
                : await transaction.product.create({
                    data: {
                        uuid: change.uuid,
                        name: productName,
                        description: productDescription,
                        unit: productUnit,
                        userUuid,
                        createdAt,
                        updatedAt: incomingUpdatedAt,
                        deletedAt: incomingDeletedAt,
                    },
                });

            const eventData = {
                uuid: savedProduct.uuid,
                name: savedProduct.name,
                description: savedProduct.description,
                unit: savedProduct.unit,
                userUuid: savedProduct.userUuid,
                createdAt: savedProduct.createdAt.toISOString(),
                updatedAt: savedProduct.updatedAt.toISOString(),
                deletedAt: savedProduct.deletedAt?.toISOString() ?? null,
            };

            await transaction.syncEvent.create({
                data: {
                    userUuid,
                    entity: "product",
                    recordUuid: savedProduct.uuid,
                    operation: "upsert",
                    data: JSON.stringify(eventData),
                },
            });

            return {
                entity: change.entity,
                uuid: change.uuid,
                status: "synced",
                synchronizedAt: new Date().toISOString(),
            };
        });
    }


    private async pushFinancialTransaction(
        userUuid: string,
        change: SyncChangeDTO
    ): Promise<SyncResultDTO> {
        const data = change.data;

        const description = data.description;
        const amount = data.amount;
        const type = data.type;
        const categoryUuid = data.categoryUuid;
        const date = data.date;
        const deletedAt = data.deletedAt;

        if (
            (description !== null &&
                description !== undefined &&
                typeof description !== "string") ||
            typeof amount !== "number" ||
            !Number.isSafeInteger(amount) ||
            amount <= 0 ||
            !["income", "expense"].includes(type as string) ||
            typeof categoryUuid !== "string" ||
            !categoryUuid ||
            typeof date !== "string" ||
            (
                deletedAt !== null &&
                deletedAt !== undefined &&
                typeof deletedAt !== "string"
            )
        ) {
            return {
                entity: change.entity,
                uuid: change.uuid,
                status: "rejected",
                reason: "invalid_data",
                message: "Dados da movimentação financeira inválidos.",
            };
        }

        const transactionDescription = description ?? null;
        const transactionAmount = amount;
        const transactionType = type as string;
        const transactionCategoryUuid = categoryUuid;

        const incomingUpdatedAt = new Date(change.updatedAt);
        const incomingDate = new Date(date);
        const incomingDeletedAt = deletedAt
            ? new Date(deletedAt)
            : null;

        if (
            Number.isNaN(incomingUpdatedAt.getTime()) ||
            Number.isNaN(incomingDate.getTime()) ||
            (
                incomingDeletedAt &&
                Number.isNaN(incomingDeletedAt.getTime())
            )
        ) {
            return {
                entity: change.entity,
                uuid: change.uuid,
                status: "rejected",
                reason: "invalid_date",
                message: "Data inválida.",
            };
        }

        return this.prisma.$transaction(async (transaction) => {
            const category = await transaction.category.findFirst({
                where: {
                    uuid: transactionCategoryUuid,
                    userUuid,
                    deletedAt: null,
                },
            });

            if (!category) {
                return {
                    entity: change.entity,
                    uuid: change.uuid,
                    status: "rejected",
                    reason: "invalid_category",
                    message: "Categoria inexistente, excluída ou pertencente a outro usuário.",
                };
            }

            const financialTransaction =
                await transaction.financialTransaction.findUnique({
                    where: {
                        uuid: change.uuid,
                    },
                });

            if (
                financialTransaction &&
                financialTransaction.userUuid !== userUuid
            ) {
                return {
                    entity: change.entity,
                    uuid: change.uuid,
                    status: "rejected",
                    reason: "ownership_conflict",
                    message: "A movimentação não pertence ao usuário autenticado.",
                };
            }

            if (financialTransaction) {
                const serverData = {
                    uuid: financialTransaction.uuid,
                    description: financialTransaction.description,
                    amount: financialTransaction.amount,
                    date: financialTransaction.date.toISOString(),
                    type: financialTransaction.type,
                    categoryUuid: financialTransaction.categoryUuid,
                    userUuid: financialTransaction.userUuid,
                    createdAt: financialTransaction.createdAt.toISOString(),
                    updatedAt: financialTransaction.updatedAt.toISOString(),
                    deletedAt:
                        financialTransaction.deletedAt?.toISOString() ?? null,
                };

                if (incomingUpdatedAt < financialTransaction.updatedAt) {
                    return {
                        entity: change.entity,
                        uuid: change.uuid,
                        status: "conflict",
                        serverData,
                    };
                }

                if (
                    incomingUpdatedAt.getTime() ===
                    financialTransaction.updatedAt.getTime()
                ) {
                    const isSameData =
                        financialTransaction.description === transactionDescription &&
                        financialTransaction.amount === transactionAmount &&
                        financialTransaction.date.getTime() === incomingDate.getTime() &&
                        financialTransaction.type === transactionType &&
                        financialTransaction.categoryUuid === transactionCategoryUuid &&
                        financialTransaction.deletedAt?.getTime() ===
                        incomingDeletedAt?.getTime();

                    return isSameData
                        ? {
                            entity: change.entity,
                            uuid: change.uuid,
                            status: "synced",
                            synchronizedAt: new Date().toISOString(),
                        }
                        : {
                            entity: change.entity,
                            uuid: change.uuid,
                            status: "conflict",
                            serverData,
                        };
                }
            }

            const createdAt = new Date(
                typeof data.createdAt === "string"
                    ? data.createdAt
                    : change.updatedAt
            );

            if (Number.isNaN(createdAt.getTime())) {
                return {
                    entity: change.entity,
                    uuid: change.uuid,
                    status: "rejected",
                    reason: "invalid_date",
                    message: "Data de criação inválida.",
                };
            }

            const savedTransaction = financialTransaction
                ? await transaction.financialTransaction.update({
                    where: {
                        uuid: change.uuid,
                    },
                    data: {
                        description: transactionDescription,
                        amount: transactionAmount,
                        date: incomingDate,
                        type: transactionType,
                        categoryUuid: transactionCategoryUuid,
                        updatedAt: incomingUpdatedAt,
                        deletedAt: incomingDeletedAt,
                    },
                })
                : await transaction.financialTransaction.create({
                    data: {
                        uuid: change.uuid,
                        description: transactionDescription,
                        amount: transactionAmount,
                        date: incomingDate,
                        type: transactionType,
                        categoryUuid: transactionCategoryUuid,
                        userUuid,
                        createdAt,
                        updatedAt: incomingUpdatedAt,
                        deletedAt: incomingDeletedAt,
                    },
                });

            const eventData = {
                uuid: savedTransaction.uuid,
                description: savedTransaction.description,
                amount: savedTransaction.amount,
                date: savedTransaction.date.toISOString(),
                type: savedTransaction.type,
                categoryUuid: savedTransaction.categoryUuid,
                userUuid: savedTransaction.userUuid,
                createdAt: savedTransaction.createdAt.toISOString(),
                updatedAt: savedTransaction.updatedAt.toISOString(),
                deletedAt: savedTransaction.deletedAt?.toISOString() ?? null,
            };

            await transaction.syncEvent.create({
                data: {
                    userUuid,
                    entity: "financial_transaction",
                    recordUuid: savedTransaction.uuid,
                    operation: "upsert",
                    data: JSON.stringify(eventData),
                },
            });

            return {
                entity: change.entity,
                uuid: change.uuid,
                status: "synced",
                synchronizedAt: new Date().toISOString(),
            };
        });
    }


}
