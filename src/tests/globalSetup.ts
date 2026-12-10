import { execSync } from "child_process";
import fs from "fs";
import path from "path";

// Recria o banco de testes (prisma/test.db) a partir das migrações.
export default function setup() {
    const dbPath = path.resolve(__dirname, "../../prisma/test.db");

    for (const file of [dbPath, `${dbPath}-journal`]) {
        if (fs.existsSync(file)) fs.rmSync(file);
    }

    execSync("npx prisma migrate deploy", {
        stdio: "ignore",
        env: { ...process.env, DATABASE_URL: "file:./test.db" },
    });
}
