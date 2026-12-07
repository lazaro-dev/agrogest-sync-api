
export interface AuthResponseDTO {
    token: string;
    user: {
        uuid: string;
        email: string;
        name?: string | null;
        createdAt: Date;
        updatedAt: Date;
    };
}