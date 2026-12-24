import { Router } from 'express';
import { getAiModels, getAiStatus, postAiTest } from '../controllers/aiController.js';

const router = Router();

router.get('/status', getAiStatus);
router.get('/models', getAiModels);
router.post('/test', postAiTest);

export default router;
