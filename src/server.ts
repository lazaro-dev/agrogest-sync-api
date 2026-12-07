
import http from "http";
import app from "@/App";
import env from "@/config/env";

const serverHttp = http.createServer(app);

const PORT: number = Number(env.PORT) || 8080;
const HOST: string = String(env.HOST) || '0.0.0.0';

serverHttp.listen(PORT, HOST, () => {
    console.log(`Ouvindo: ${HOST}:${PORT}`)
})
