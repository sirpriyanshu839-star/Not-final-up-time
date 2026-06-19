import { Router, type IRouter } from "express";
import healthRouter from "./health";
import monitorsRouter from "./monitors";
import statusPagesRouter from "./statusPages";
import integrationsRouter from "./integrations";
import teamRouter from "./team";

const router: IRouter = Router();

router.use(healthRouter);
router.use(monitorsRouter);
router.use(statusPagesRouter);
router.use(integrationsRouter);
router.use(teamRouter);

export default router;
