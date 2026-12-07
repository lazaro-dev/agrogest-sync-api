import { TokenJWTUtil } from "@/utils/TokenJWTUtil";
import { type NextFunction, type Request, type Response } from "express";

export function handle() {
    return async function
        (req: Request, res: Response, next: NextFunction) {

        try {
            const authorization = req.headers.authorization;
            const [scheme, accessToken] = authorization?.split(" ") ?? [];

            if (scheme !== "Bearer" || !accessToken) {
                return res.status(401).json({ message: "Não autenticado" });
            }

            const userUuid = TokenJWTUtil.getUserUuid(accessToken);

            req.user = { uuid: userUuid };

            return next();

        } catch (error: any) {
            return res.status(401).json({ message: 'Token Inválido' });
        }
    }
}