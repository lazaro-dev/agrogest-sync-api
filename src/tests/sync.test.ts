import request from "supertest";
import { randomUUID } from "crypto";
import app from "@/App";
import { PrismaClientService } from "@/database/PrismaClient";

// Cenários de teste da sincronização (CT01–CT13), utilizados na avaliação do TCC.
// Cada teste simula as requisições que o aplicativo realiza durante o Push e o Pull.

const api = request(app);

type Change = {
    entity: "category" | "financial_transaction" | "product" | "stock_movement";
    operation: "upsert";
    uuid: string;
    updatedAt: string;
    data: Record<string, unknown>;
};

async function createUser(email = `user-${randomUUID()}@teste.com`) {
    const response = await api
        .post("/api/v1/auth/register")
        .send({ name: "Usuário Teste", email, password: "senha123" });

    expect(response.status).toBe(201);

    return { email, token: response.body.token as string, uuid: response.body.user.uuid as string };
}

function push(token: string, changes: Change[]) {
    return api
        .post("/api/v1/sync")
        .set("Authorization", `Bearer ${token}`)
        .send({ changes });
}

function pull(token: string, cursor = 0, limit = 100) {
    return api
        .get(`/api/v1/sync?cursor=${cursor}&limit=${limit}`)
        .set("Authorization", `Bearer ${token}`);
}

function time(minutes: number) {
    return new Date(Date.UTC(2026, 10, 1, 12, minutes)).toISOString();
}

function category(uuid: string, updatedAt: string, name = "Insumos", deletedAt: string | null = null): Change {
    return {
        entity: "category",
        operation: "upsert",
        uuid,
        updatedAt,
        data: { name, type: "expense", createdAt: time(0), deletedAt },
    };
}

function product(uuid: string, updatedAt: string, deletedAt: string | null = null): Change {
    return {
        entity: "product",
        operation: "upsert",
        uuid,
        updatedAt,
        data: { name: "Ração", description: null, unit: "kg", createdAt: time(0), deletedAt },
    };
}

function transaction(uuid: string, categoryUuid: string, updatedAt: string, amount = 15000): Change {
    return {
        entity: "financial_transaction",
        operation: "upsert",
        uuid,
        updatedAt,
        data: {
            description: "Compra de sementes",
            amount,
            type: "expense",
            categoryUuid,
            date: time(0),
            createdAt: time(0),
            deletedAt: null,
        },
    };
}

function movement(uuid: string, productUuid: string, type: "entry" | "exit", quantity: number, updatedAt = time(1)): Change {
    return {
        entity: "stock_movement",
        operation: "upsert",
        uuid,
        updatedAt,
        data: { productUuid, type, quantity, description: null, date: updatedAt, createdAt: updatedAt, deletedAt: null },
    };
}

async function stockBalance(productUuid: string) {
    const movements = await PrismaClientService.stockMovement.findMany({ where: { productUuid } });

    return movements.reduce((total, m) => (m.type === "entry" ? total + m.quantity : total - m.quantity), 0);
}

describe("CT01 – Autenticação e proteção das rotas de sincronização", () => {
    it("rejeita sincronização sem token e aceita com o token obtido no cadastro", async () => {
        const withoutToken = await api.get("/api/v1/sync");
        expect(withoutToken.status).toBe(401);

        const { token } = await createUser();
        const withToken = await pull(token);
        expect(withToken.status).toBe(200);
    });
});

describe("CT02 – Envio (Push) de registros criados offline", () => {
    it("aceita categoria, movimentação financeira, produto e entrada de estoque e registra os eventos", async () => {
        const { token } = await createUser();
        const categoryUuid = randomUUID();
        const productUuid = randomUUID();

        const response = await push(token, [
            category(categoryUuid, time(1)),
            transaction(randomUUID(), categoryUuid, time(1)),
            product(productUuid, time(1)),
            movement(randomUUID(), productUuid, "entry", 10),
        ]);

        expect(response.status).toBe(200);
        expect(response.body.results.map((r: { status: string }) => r.status)).toEqual([
            "synced", "synced", "synced", "synced",
        ]);
        expect(await PrismaClientService.syncEvent.count()).toBe(4);
    });
});

describe("CT03 – Recuperação incremental (Pull) por cursor", () => {
    it("retorna apenas eventos posteriores ao cursor e pagina conforme o limite", async () => {
        const { token } = await createUser();
        await push(token, [
            category(randomUUID(), time(1)),
            category(randomUUID(), time(1)),
            category(randomUUID(), time(1)),
        ]);

        const firstPage = await pull(token, 0, 2);
        expect(firstPage.body.changes).toHaveLength(2);
        expect(firstPage.body.hasMore).toBe(true);

        const secondPage = await pull(token, firstPage.body.nextCursor, 2);
        expect(secondPage.body.changes).toHaveLength(1);
        expect(secondPage.body.hasMore).toBe(false);

        const nothingNew = await pull(token, secondPage.body.nextCursor);
        expect(nothingNew.body.changes).toHaveLength(0);
        expect(nothingNew.body.nextCursor).toBe(secondPage.body.nextCursor);
    });
});

describe("CT04 – Recuperação dos dados em outro dispositivo", () => {
    it("um novo login da mesma conta recupera todos os registros a partir do cursor inicial", async () => {
        const { email, token } = await createUser();
        const categoryUuid = randomUUID();
        const productUuid = randomUUID();
        await push(token, [
            category(categoryUuid, time(1)),
            transaction(randomUUID(), categoryUuid, time(1)),
            product(productUuid, time(1)),
            movement(randomUUID(), productUuid, "entry", 5),
        ]);

        const login = await api.post("/api/v1/auth/login").send({ email, password: "senha123" });
        expect(login.status).toBe(200);

        const recovered = await pull(login.body.token, 0);
        expect(recovered.body.changes.map((c: { entity: string }) => c.entity).sort()).toEqual([
            "category", "financial_transaction", "product", "stock_movement",
        ]);
    });
});

describe("CT05 – Reenvio após falha de comunicação", () => {
    it("o reenvio do mesmo lote é reconhecido como sincronizado, sem duplicar eventos nem saldo", async () => {
        const { token } = await createUser();
        const productUuid = randomUUID();
        const batch = [product(productUuid, time(1)), movement(randomUUID(), productUuid, "entry", 10)];

        await push(token, batch);
        // Simula o aplicativo que não recebeu a resposta e envia novamente o mesmo lote.
        const resend = await push(token, batch);

        expect(resend.body.results.map((r: { status: string }) => r.status)).toEqual(["synced", "synced"]);
        expect(await PrismaClientService.syncEvent.count()).toBe(2);
        expect(await stockBalance(productUuid)).toBe(10);
    });
});

describe("CT06 – Conflito entre dispositivos em registros modificáveis (LWW)", () => {
    it("rejeita como conflito a versão mais antiga e aceita a mais recente", async () => {
        const { token } = await createUser();
        const uuid = randomUUID();
        await push(token, [category(uuid, time(1), "Insumos")]);

        // Dispositivo A sincroniza uma alteração feita às 12:10.
        await push(token, [category(uuid, time(10), "Insumos agrícolas")]);

        // Dispositivo B, que estava offline, envia uma alteração feita às 12:05.
        const older = await push(token, [category(uuid, time(5), "Sementes")]);
        expect(older.body.results[0].status).toBe("conflict");
        expect(older.body.results[0].serverData.name).toBe("Insumos agrícolas");

        // Uma alteração posterior (12:20) prevalece.
        const newer = await push(token, [category(uuid, time(20), "Sementes")]);
        expect(newer.body.results[0].status).toBe("synced");

        const saved = await PrismaClientService.category.findUnique({ where: { uuid } });
        expect(saved?.name).toBe("Sementes");
    });
});

describe("CT07 – Propagação da exclusão lógica", () => {
    it("a exclusão é aceita e disponibilizada aos demais dispositivos no Pull", async () => {
        const { token } = await createUser();
        const uuid = randomUUID();
        await push(token, [product(uuid, time(1))]);

        const deletion = await push(token, [product(uuid, time(2), time(2))]);
        expect(deletion.body.results[0].status).toBe("synced");

        const events = await pull(token, 0);
        const last = events.body.changes[events.body.changes.length - 1];
        expect(last.uuid).toBe(uuid);
        expect(last.data.deletedAt).toBe(time(2));
    });
});

describe("CT08 – Saída de estoque sem saldo suficiente", () => {
    it("rejeita a saída e mantém o saldo inalterado", async () => {
        const { token } = await createUser();
        const productUuid = randomUUID();
        await push(token, [
            product(productUuid, time(1)),
            movement(randomUUID(), productUuid, "entry", 10),
            movement(randomUUID(), productUuid, "exit", 8),
        ]);

        const response = await push(token, [movement(randomUUID(), productUuid, "exit", 5)]);

        expect(response.body.results[0].status).toBe("rejected");
        expect(response.body.results[0].reason).toBe("insufficient_stock");
        expect(await stockBalance(productUuid)).toBe(2);
    });
});

describe("CT09 – Saídas concorrentes de dois dispositivos", () => {
    it("aceita apenas uma das saídas quando o saldo não comporta ambas", async () => {
        const { token } = await createUser();
        const productUuid = randomUUID();
        await push(token, [product(productUuid, time(1)), movement(randomUUID(), productUuid, "entry", 10)]);

        // Dois dispositivos registraram offline uma saída de 7 unidades e sincronizam ao mesmo tempo.
        const [deviceA, deviceB] = await Promise.all([
            push(token, [movement(randomUUID(), productUuid, "exit", 7, time(2))]),
            push(token, [movement(randomUUID(), productUuid, "exit", 7, time(3))]),
        ]);

        const statuses = [deviceA.body.results[0].status, deviceB.body.results[0].status].sort();
        expect(statuses).toEqual(["rejected", "synced"]);
        expect(await stockBalance(productUuid)).toBe(3);
    });
});

describe("CT10 – Imutabilidade das movimentações de estoque", () => {
    it("rejeita a alteração de uma movimentação já aceita", async () => {
        const { token } = await createUser();
        const productUuid = randomUUID();
        const movementUuid = randomUUID();
        await push(token, [product(productUuid, time(1)), movement(movementUuid, productUuid, "entry", 10)]);

        const response = await push(token, [movement(movementUuid, productUuid, "entry", 50, time(5))]);

        expect(response.body.results[0].status).toBe("rejected");
        expect(response.body.results[0].reason).toBe("immutable_movement");
        expect(await stockBalance(productUuid)).toBe(10);
    });
});

describe("CT11 – Nova tentativa após rejeição", () => {
    it("uma saída rejeitada é aceita ao ser reenviada depois que o saldo é regularizado", async () => {
        const { token } = await createUser();
        const productUuid = randomUUID();
        const exit = movement(randomUUID(), productUuid, "exit", 5, time(2));
        await push(token, [product(productUuid, time(1))]);

        const first = await push(token, [exit]);
        expect(first.body.results[0].status).toBe("rejected");

        await push(token, [movement(randomUUID(), productUuid, "entry", 5, time(3))]);

        const retry = await push(token, [exit]);
        expect(retry.body.results[0].status).toBe("synced");
        expect(await stockBalance(productUuid)).toBe(0);
    });
});

describe("CT12 – Isolamento dos dados entre usuários", () => {
    it("um usuário não recupera nem altera registros de outro usuário", async () => {
        const userA = await createUser();
        const userB = await createUser();
        const categoryUuid = randomUUID();
        await push(userA.token, [category(categoryUuid, time(1))]);

        const pullB = await pull(userB.token, 0);
        expect(pullB.body.changes).toHaveLength(0);

        const overwrite = await push(userB.token, [category(categoryUuid, time(30), "Alterada por B")]);
        expect(overwrite.body.results[0].status).toBe("rejected");
        expect(overwrite.body.results[0].reason).toBe("ownership_conflict");

        const useForeignCategory = await push(userB.token, [transaction(randomUUID(), categoryUuid, time(1))]);
        expect(useForeignCategory.body.results[0].reason).toBe("invalid_category");
    });
});

describe("CT13 – Validação dos dados recebidos", () => {
    it("rejeita requisições com formato inválido e registros com valores inválidos", async () => {
        const { token } = await createUser();

        const malformed = await api
            .post("/api/v1/sync")
            .set("Authorization", `Bearer ${token}`)
            .send({ changes: [{ entity: "invalida", uuid: "abc" }] });
        expect(malformed.status).toBe(422);

        const productUuid = randomUUID();
        await push(token, [product(productUuid, time(1))]);
        const negative = await push(token, [movement(randomUUID(), productUuid, "entry", -3)]);
        expect(negative.body.results[0].reason).toBe("invalid_data");
    });
});
