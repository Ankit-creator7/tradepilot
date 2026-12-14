import path from 'path';
import { Router } from 'express';
import multer from 'multer';
import ExcelJS from 'exceljs';
import { requireAuth } from '../middleware/requireAuth.js';
import { importExecutionsService } from '../services/executionImportService.js';
import { matchUserExecutionsService } from '../services/matchingService.js';
import { syncUserMultiLegGroupsService } from '../services/multiLegService.js';
import Execution from '../models/Execution.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
});

const router = Router();

const ALLOWED_IMPORT_EXTENSIONS = new Set(['.csv', '.xlsx']);

function formatUtcDateForCsv(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(date.getUTCDate())}-${pad(date.getUTCMonth() + 1)}-${date.getUTCFullYear()} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`;
}

function extractExcelCellText(cell) {
  if (!cell || cell.value === null || cell.value === undefined) return '';
  const val = cell.value;
  if (val instanceof Date) {
    return formatUtcDateForCsv(val);
  }
  if (typeof val === 'object') {
    if (Array.isArray(val.richText)) {
      return val.richText.map((part) => part.text || '').join('');
    }
    if (val.result !== undefined && val.result !== null) {
      if (val.result instanceof Date) {
        return formatUtcDateForCsv(val.result);
      }
      return String(val.result);
    }
    if (val.text !== undefined) {
      return String(val.text);
    }
  }
  return String(val);
}

function escapeCsvCell(value) {
  const str = String(value ?? '').replace(/\r?\n/g, ' ');
  if (str.includes(',') || str.includes('"')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function worksheetToCsv(worksheet) {
  const lines = [];
  worksheet.eachRow({ includeEmpty: false }, (row) => {
    const colCount = Math.max(row.cellCount || 0, worksheet.columnCount || 0);
    const cells = [];
    for (let col = 1; col <= colCount; col += 1) {
      cells.push(escapeCsvCell(extractExcelCellText(row.getCell(col))));
    }
    while (cells.length > 0 && cells[cells.length - 1] === '') {
      cells.pop();
    }
    if (cells.some((c) => c !== '')) {
      lines.push(cells.join(','));
    }
  });
  return lines.join('\n');
}

async function extractCsvFromUpload(buffer, ext) {
  if (ext === '.csv') {
    return buffer.toString('utf-8');
  }

  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer);
  } catch {
    const err = new Error('Invalid or corrupted .xlsx workbook');
    err.statusCode = 400;
    throw err;
  }

  if (!workbook.worksheets || workbook.worksheets.length === 0) {
    const err = new Error('Uploaded .xlsx workbook contains no worksheets');
    err.statusCode = 400;
    throw err;
  }

  const targetSheet =
    workbook.worksheets.find((sheet) => {
      const sample = worksheetToCsv(sheet).toLowerCase();
      return (
        sample.includes('scrip name') ||
        sample.includes('stock name') ||
        sample.includes('execution date') ||
        sample.includes('symbol')
      );
    }) || workbook.worksheets[0];

  return worksheetToCsv(targetSheet);
}

// POST /api/executions/import - Upload broker report and auto-run position walk matching
router.post('/import', requireAuth, upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: { message: 'No file uploaded' } });
    }

    const originalName = req.file.originalname || '';
    const ext = path.extname(originalName).toLowerCase();
    if (!ALLOWED_IMPORT_EXTENSIONS.has(ext)) {
      return res.status(400).json({
        error: { message: 'Unsupported file format. Please upload a .csv or .xlsx broker report.' },
      });
    }

    const fileContent = await extractCsvFromUpload(req.file.buffer, ext);
    if (!fileContent || !fileContent.trim()) {
      return res.status(400).json({ error: { message: 'Uploaded file contains no readable rows' } });
    }

    const broker = req.body.broker || 'groww';

    const result = await importExecutionsService({
      userId: req.user.id,
      broker,
      fileContent,
      filename: originalName,
    });

    // Auto-trigger position walk matching and multi-leg strategy detection
    const matchResult = await matchUserExecutionsService(req.user.id);
    const multiLegResult = await syncUserMultiLegGroupsService(req.user.id);

    res.status(200).json({
      message: `Processed ${result.totalParsed} executions: ${result.importedCount} new, ${result.skippedCount} skipped. Position walk matched ${matchResult.tradesCreated + matchResult.tradesUpdated} trades (${multiLegResult.detectedCount} multi-leg structures).`,
      result: {
        ...result,
        matchResult,
        multiLegDetectedCount: multiLegResult.detectedCount,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/executions - List stored executions for authenticated user
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const parsedLimit = parseInt(req.query.limit, 10);
    const limit = Math.max(1, Math.min(Number.isFinite(parsedLimit) ? parsedLimit : 50, 200));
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
