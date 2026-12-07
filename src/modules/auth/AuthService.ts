
import type UserRepository from "@/modules/user/UserRepository";
import type { RegisterDTO } from "@/modules/auth/dto/RegisterDTO";
import type { LoginDTO } from "@/modules/auth/dto/LoginDTO";
import type { AuthResponseDTO } from "@/modules/auth/dto/AuthResponseDTO";

import { BadRequestError } from "@/errors/BadRequestError";
import { UnauthorizedError } from "@/errors/UnauthorizedError";

import { TokenJWTUtil } from "@/utils/TokenJWTUtil";
import { PasswordUtil } from "@/utils/PasswordUtil";

export class AuthService {
  constructor(
    private readonly userRepository: UserRepository,
  ) { }

  async login(dto: LoginDTO): Promise<AuthResponseDTO> {
    const user = await this.userRepository.findByEmail(dto.email);

    if (!user) {
      throw new UnauthorizedError("Usuário ou senha incorreta.");
    }

    const isCorrectPassword = await PasswordUtil.compare(
      dto.password,
      user.password,
    );

    if (!isCorrectPassword) {
      throw new UnauthorizedError("Usuário ou senha incorreta.");
    }

    const token = TokenJWTUtil.generateToken(user.uuid);

    return {
      token,
      user: {
        uuid: user.uuid,
        email: user.email,
        name: user.name,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
    };
  }

  async register(dto: RegisterDTO): Promise<AuthResponseDTO> {
    const existingUser = await this.userRepository.findByEmail(dto.email);

    if (existingUser) {
      throw new BadRequestError("Já existe um usuário cadastrado com esse e-mail.");
    }

    const user = await this.userRepository.create({
      email: dto.email,
      password: dto.password,
      name: dto.name,
    });

    const token = TokenJWTUtil.generateToken(user.uuid);

    return {
      token,
      user: {
        uuid: user.uuid,
        email: user.email,
        name: user.name,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
    };
  }

  async getAuthenticatedUser(uuid: string) {
    const user = await this.userRepository.findByUuid(uuid);

    if (!user) {
      throw new UnauthorizedError("Usuário não encontrado.");
    }

    return {
      uuid: user.uuid,
      email: user.email,
      name: user.name,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}
