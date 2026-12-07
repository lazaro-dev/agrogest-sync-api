import { User } from "@/modules/user/entity/User";
import { User as PrismaCategory } from "@prisma/client";

export class UserMapper {
    static toDomain(data: PrismaCategory): User {
        return new User(
            data.uuid,
            data.email,
            data.password,
            data.createdAt,
            data.updatedAt,
            data.name,
        );
    }
}