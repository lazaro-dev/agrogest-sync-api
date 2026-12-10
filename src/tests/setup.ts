import { PrismaClientService } from "@/database/PrismaClient";

beforeEach(async () => {
    await PrismaClientService.syncEvent.deleteMany();
    await PrismaClientService.stockMovement.deleteMany();
    await PrismaClientService.financialTransaction.deleteMany();
    await PrismaClientService.product.deleteMany();
    await PrismaClientService.category.deleteMany();
    await PrismaClientService.user.deleteMany();
});

afterAll(async () => {
    await PrismaClientService.$disconnect();
});
