
import type { PrismaClient } from "@prisma/client";
import type UserRepository from "@/modules/user/UserRepository";
import { UserMapper } from "@/modules/user/mapper/UserMapper";
import type { CreateUserDTO } from "@/modules/user/dto/CreateUserDTO";
import { PasswordUtil } from "@/utils/PasswordUtil";

export class UserRepositoryPrisma implements UserRepository {
  constructor(private readonly prisma: PrismaClient) { }

  async findByEmail(email: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user) return null;

    return UserMapper.toDomain(user);
  }

  async findByUuid(uuid: string) {
    const user = await this.prisma.user.findUnique({
      where: { uuid },
    });

    if (!user) return null;

    return UserMapper.toDomain(user);
  }

  async create(data: CreateUserDTO) {
    const password = PasswordUtil.hash(data.password);

    const user = await this.prisma.user.create({
      data: {
        name: data.name,
        email: data.email,
        password,
      },
    });

    return UserMapper.toDomain(user);
  }
}
