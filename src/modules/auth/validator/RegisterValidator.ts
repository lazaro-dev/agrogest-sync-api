import { z } from "zod";

export const RegisterValidator = z.object({
    email: z
        .string("E-mail inválido")
        .trim()
        .toLowerCase()
        .email("Informe um e-mail válido")
        .max(100, "O e-mail deve ter no máximo 100 caracteres"),

    password: z
        .string("Senha inválida")
        .min(6, "A senha deve ter no mínimo 6 caracteres"),

    name: z
        .string("Nome inválido")
        .trim()
        .min(3, "O nome deve ter no mínimo 3 caracteres")
        .nullable()
        .optional(),
});