import swaggerJSDoc from 'swagger-jsdoc';

export const swaggerDefinition = {
    openapi: '3.0.0',
    info: {
        title: "Glorious API",
        version: "1.0.0",
        description: "API para gerenciamento financeiro, controle de estoque e sincronização de dados",
    },
    host: `http://${process.env.HOST}:${process.env.PORT}/api/v1/`,
    description: "Servidor da API",
}

export const options = {
    swaggerDefinition,
    apis: ['./**/*.yaml'],
};

export const swaggerSpec = swaggerJSDoc(options);