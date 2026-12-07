import { HttpError } from "@/errors/HttpError";
import { authControllerFactory } from "@/modules/auth/AuthFactory";
import express, { type NextFunction, type Request, type Response } from "express";
import { handle as handleAuth } from "@/middlewares/AuthMidleware";
import { handle as handleValidator, ValidatorTarget } from "@/middlewares/ValidatorMiddleware";
import { RegisterValidator } from "@/modules/auth/validator/RegisterValidator";
import { LoginValidator } from "@/modules/auth/validator/LoginValidator";
import { syncControllerFactory } from "@/modules/sync/SyncFactory";
import { SyncValidator } from "@/modules/sync/validator/SyncValidator";

const router = express.Router();

const authController = authControllerFactory();
const syncController = syncControllerFactory();


router.post("/auth/register", handleValidator(RegisterValidator), (req, res) => authController.register(req, res));
router.post("/auth/login", handleValidator(LoginValidator), (req, res) => authController.login(req, res));

router.get("/auth/me", handleAuth(), (req, res) => authController.me(req, res));

router.post(
    "/sync",
    handleAuth(),
    handleValidator(SyncValidator),
    syncController.push
);

router.get(
    "/sync",
    handleAuth(),
    syncController.pull
);

router.use((err: Error, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
        return next(err);
    }

    if (err instanceof HttpError) {
        return res.status(err.statusCode).json({
            message: err.message,
        });
    }

    return res.status(500).json({
        message: "Erro interno do servidor.",
    });
});


export default router;