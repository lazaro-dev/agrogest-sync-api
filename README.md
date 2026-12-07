# Glorious TCC — API

API REST desenvolvida em Node.js e TypeScript para atender ao aplicativo mobile de gestão financeira e controle de estoque. É responsável pela autenticação dos usuários, persistência dos dados no servidor e sincronização das informações entre dispositivos.

## Tecnologias utilizadas

- **Node.js:** ambiente de execução.
- **TypeScript:** linguagem de desenvolvimento.
- **Express:** framework para construção da API REST.
- **Prisma ORM:** acesso e gerenciamento do banco de dados.
- **SQLite:** banco de dados utilizado no servidor.
- **Zod:** validação dos dados recebidos.
- **JWT:** autenticação e autorização das requisições.
- **bcrypt:** hash de senhas.
- **Swagger:** documentação dos endpoints.
- **Vitest e Supertest:** ferramentas de testes.
- **Docker:** containerização e execução do serviço.

## Estrutura do projeto

O código-fonte está organizado dentro de `src/`, com separação por responsabilidades e módulos:

```text
src/
├── App.ts
├── server.ts
├── config/
├── database/
├── docs/
│   ├── components/
│   └── routes/
├── errors/
├── middlewares/
├── modules/
│   ├── auth/
│   ├── sync/
│   └── user/
├── routes/
├── tests/
├── types/
└── utils/
```

### Responsabilidade das pastas

| Pasta | Responsabilidade |
|---|---|
| `config` | Configurações e validação das variáveis de ambiente. |
| `database` | Configuração do cliente Prisma. |
| `docs` | Documentação dos endpoints e esquemas utilizados pelo Swagger. |
| `errors` | Classes para tratamento de erros da aplicação. |
| `middlewares` | Autenticação e validação das requisições. |
| `modules` | Implementação das funcionalidades da API. |
| `routes` | Definição e organização das rotas. |
| `tests` | Configuração e suporte aos testes. |
| `types` | Definições de tipos complementares. |
| `utils` | Utilitários de autenticação e segurança. |

Os módulos são organizados por funcionalidade:

- `auth`: cadastro, login e autenticação dos usuários.
- `sync`: recebimento e recuperação das alterações dos dispositivos.
- `user`: operações relacionadas aos usuários.

Os módulos utilizam controllers, services, repositories, DTOs e validadores conforme a necessidade.

## Funcionamento da sincronização

A sincronização é dividida em duas operações: envio de alterações (Push) e recuperação de alterações (Pull).

### 1. Push — recebimento de alterações

O aplicativo envia para a API os registros que precisam ser sincronizados.

A API realiza as seguintes operações:

1. Identifica o usuário autenticado.
2. Recebe e valida as alterações enviadas.
3. Processa os registros de acordo com seu tipo.
4. Verifica conflitos e regras de consistência.
5. Persiste as alterações aceitas e registra os eventos de sincronização.
6. Retorna o resultado individual de cada registro.

Os resultados podem indicar:

- `synced`: alteração aceita e sincronizada.
- `conflict`: existe uma versão mais recente no servidor.
- `rejected`: alteração recusada por alguma regra de validação ou consistência.

### 2. Pull — recuperação de alterações

Após o Push, o aplicativo consulta a API para recuperar os eventos registrados no servidor.

A recuperação utiliza um cursor incremental, permitindo solicitar somente os eventos posteriores ao último ponto de sincronização conhecido.

A API retorna os eventos em ordem crescente de identificação, respeitando o limite de registros solicitado. Quando existem mais eventos disponíveis, informa a continuidade da consulta por meio do cursor e da indicação de que há mais resultados.

### Tratamento de conflitos e consistência

Para categorias, produtos e movimentações financeiras, a API utiliza a comparação do campo `updatedAt` para decidir qual versão deve prevalecer. Esse comportamento segue a estratégia Last Write Wins (LWW).

As movimentações de estoque recebem tratamento diferente: são consideradas registros imutáveis após a aceitação. A API valida o saldo disponível antes de aceitar uma saída, impedindo que uma movimentação aprovada resulte em estoque negativo.

As operações de movimentação de estoque também são serializadas dentro da instância da API para evitar processamento concorrente dessas operações no mesmo processo.

## Configuração e execução

### Pré-requisitos

- Node.js 22.
- npm.
- Docker e Docker Compose (para execução em container).

### Variáveis de ambiente

A API utiliza as seguintes variáveis:

| Variável | Descrição |
|---|---|
| `NODE_ENV` | Ambiente de execução. |
| `PORT` | Porta HTTP da API. |
| `HOST` | Endereço de interface utilizado pelo servidor. |
| `DATABASE_URL` | Caminho de conexão com o banco SQLite. |
| `JWT_SECRET` | Segredo utilizado na geração e validação dos tokens JWT. |

### Executar localmente

Instale as dependências:

```bash
npm ci
```

Configure as variáveis de ambiente necessárias, incluindo `DATABASE_URL` e `JWT_SECRET`.

Execute a API em ambiente de desenvolvimento:

```bash
npm run dev
```

### Executar com Docker Compose

Na raiz do projeto, execute:

```bash
docker compose up -d --build
```

Para acompanhar os logs:

```bash
docker compose logs -f api
```

Para interromper o serviço:

```bash
docker compose down
```

O banco SQLite é armazenado no volume `sqlite_data`, permitindo preservar os dados entre recriações do container.

### Outros comandos

```bash
npm run build
npm start
npm test
```

- `npm run build`: gera a versão compilada da aplicação.
- `npm start`: aplica as migrações pendentes e inicia a versão compilada.
- `npm test`: executa os testes com Vitest.

## Integração com o aplicativo

A API utiliza o prefixo `/api/v1` para os endpoints da aplicação.

O aplicativo realiza a autenticação e utiliza o token JWT nas requisições protegidas. A sincronização é realizada pelos endpoints de envio e recuperação de alterações, mantendo os dados locais e remotos atualizados conforme as regras implementadas.