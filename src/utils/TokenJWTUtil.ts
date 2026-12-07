
import env from "@/config/env";
import { sign, verify } from "jsonwebtoken";

export class TokenJWTUtil {
    static getUserUuid(accessToken: string): string {
        const { sub } = verify(accessToken, env.JWT_SECRET);

        if (typeof sub !== "string" || !sub) {
            throw new Error("Token não possui um UUID válido.");
        }

        return sub;
    }

    static generateToken(userUuid: string): string {
        return sign({}, env.JWT_SECRET, {
            subject: userUuid,
            expiresIn: "30d",
        });
    }
}
