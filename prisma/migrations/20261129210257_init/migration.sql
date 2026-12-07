-- CreateTable
CREATE TABLE "categories" (
    "uuid" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "userUuid" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "categories_userUuid_fkey" FOREIGN KEY ("userUuid") REFERENCES "users" ("uuid") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "financial_transactions" (
    "uuid" TEXT NOT NULL PRIMARY KEY,
    "description" TEXT,
    "amount" INTEGER NOT NULL,
    "date" DATETIME NOT NULL,
    "type" TEXT NOT NULL,
    "categoryUuid" TEXT NOT NULL,
    "userUuid" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "financial_transactions_userUuid_fkey" FOREIGN KEY ("userUuid") REFERENCES "users" ("uuid") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "financial_transactions_categoryUuid_userUuid_fkey" FOREIGN KEY ("categoryUuid", "userUuid") REFERENCES "categories" ("uuid", "userUuid") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "products" (
    "uuid" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "unit" TEXT NOT NULL,
    "userUuid" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "products_userUuid_fkey" FOREIGN KEY ("userUuid") REFERENCES "users" ("uuid") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "stock_movements" (
    "uuid" TEXT NOT NULL PRIMARY KEY,
    "productUuid" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "quantity" REAL NOT NULL,
    "description" TEXT,
    "date" DATETIME NOT NULL,
    "userUuid" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "stock_movements_userUuid_fkey" FOREIGN KEY ("userUuid") REFERENCES "users" ("uuid") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "stock_movements_productUuid_userUuid_fkey" FOREIGN KEY ("productUuid", "userUuid") REFERENCES "products" ("uuid", "userUuid") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "categories_userUuid_updatedAt_idx" ON "categories"("userUuid", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "categories_uuid_userUuid_key" ON "categories"("uuid", "userUuid");

-- CreateIndex
CREATE INDEX "financial_transactions_userUuid_updatedAt_idx" ON "financial_transactions"("userUuid", "updatedAt");

-- CreateIndex
CREATE INDEX "financial_transactions_categoryUuid_userUuid_idx" ON "financial_transactions"("categoryUuid", "userUuid");

-- CreateIndex
CREATE UNIQUE INDEX "financial_transactions_uuid_userUuid_key" ON "financial_transactions"("uuid", "userUuid");

-- CreateIndex
CREATE INDEX "products_userUuid_updatedAt_idx" ON "products"("userUuid", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "products_uuid_userUuid_key" ON "products"("uuid", "userUuid");

-- CreateIndex
CREATE INDEX "stock_movements_userUuid_updatedAt_idx" ON "stock_movements"("userUuid", "updatedAt");

-- CreateIndex
CREATE INDEX "stock_movements_productUuid_userUuid_idx" ON "stock_movements"("productUuid", "userUuid");

-- CreateIndex
CREATE UNIQUE INDEX "stock_movements_uuid_userUuid_key" ON "stock_movements"("uuid", "userUuid");
