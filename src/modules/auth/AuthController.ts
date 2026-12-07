
import type { Request, Response } from "express";

import { AuthService } from "@/modules/auth/AuthService";
import type { RegisterDTO } from "@/modules/auth/dto/RegisterDTO";
import type { LoginDTO } from "@/modules/auth/dto/LoginDTO";

export class AuthController {
  constructor(
    private readonly authService: AuthService,
  ) { }

  async login(req: Request, res: Response) {
    const dto: LoginDTO = {
      email: req.body.email,
      password: req.body.password,
    };

    const result = await this.authService.login(dto);

    return res.status(200).json(result);
  }

  async register(req: Request, res: Response) {
    const dto: RegisterDTO = {
      email: req.body.email,
      password: req.body.password,
      name: req.body.name,
    };

    const result = await this.authService.register(dto);

    return res.status(201).json(result);
  }

  async me(req: Request, res: Response) {
    const userUuid = req.user?.uuid;

    if (!userUuid) {
      return res.status(401).json({
        message: "Não autenticado",
      });
    }

    const user = await this.authService.getAuthenticatedUser(userUuid);

    return res.status(200).json(user);
  }
}
