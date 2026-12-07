
import type { CreateUserDTO } from "@/modules/user/dto/CreateUserDTO";
import type { User } from "@/modules/user/entity/User";

export default interface UserRepository {
  findByEmail(email: string): Promise<User | null>;
  findByUuid(uuid: string): Promise<User | null>;
  create(data: CreateUserDTO): Promise<User>;
}
