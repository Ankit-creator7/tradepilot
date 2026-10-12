import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../middleware/requireAuth.js';
import { importExecutionsService } from '../services/executionImportService.js';
import Execution from '../models/Execution.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
});

const router = Router();

// POST /api/executions/import - Upload and process broker report
router.post('/import', requireAuth, upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: { message: 'No file uploaded' } });
    }

    const fileContent = req.file.buffer.toString('utf-8');
    const broker = req.body.broker || 'groww';

    const result = await importExecutionsService({
      userId: req.user.id,
      broker,
      fileContent,
      filename: req.file.originalname,
    });

    res.status(200).json({
      message: `Processed ${result.totalParsed} executions: ${result.importedCount} new, ${result.skippedCount} skipped (duplicates).`,
      result,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/executions - List stored executions for authenticated user
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);
    const executions = await Execution.find({ userId: req.user.id })
      .sort({ executedAt: -1 })
      .limit(limit)
      .lean();

    const count = await Execution.countDocuments({ userId: req.user.id });

    res.status(200).json({
      totalCount: count,
      returnedCount: executions.length,
      executions,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
