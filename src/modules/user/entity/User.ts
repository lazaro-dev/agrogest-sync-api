export class User {
    constructor(
        public readonly uuid: string,
        public readonly email: string,
        public readonly password: string,
        public readonly createdAt: Date,
        public readonly updatedAt: Date,
        public readonly name?: string | null,
    ) {
    }
}