import crypto from 'crypto';
import Execution from '../models/Execution.js';
import { parseGrowwFnoPnl } from './importers/growwFnoParser.js';

/**
 * Import executions from a broker report.
 * Handles parsing, validation, idempotency, and bulk storage.
 *
 * @param {object} params
 * @param {string} params.userId
 * @param {string} params.broker
 * @param {string} params.fileContent
 * @param {string} params.filename
 * @returns {Promise<object>} import result summary
 */
export async function importExecutionsService({
  userId,
  broker = 'groww',
  fileContent,
  filename = '',
}) {
  const importBatchId = (typeof crypto !== 'undefined' && crypto.randomUUID)
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

  let parseResult;

  if (broker === 'groww') {
    // Check if it's the F&O P&L statement or stock order history
    if (fileContent.includes('P&L Statement for Futures & Options') || fileContent.includes('Realised trades')) {
      parseResult = parseGrowwFnoPnl(fileContent, userId, importBatchId);
    } else {
      throw new Error('Unsupported Groww file format. Please upload your Groww F&O P&L Statement.');
    }
  } else {
    throw new Error(`Unsupported broker: ${broker}`);
  }

  const { executions, summary, errors } = parseResult;

  if (!executions || executions.length === 0) {
    return {
      success: false,
      message: 'No valid executions found in file',
      importedCount: 0,
      skippedCount: 0,
      errors,
    };
  }

  // Idempotency: Find existing dedupHashes
  const hashes = executions.map((e) => e.dedupHash);
  const existingRecords = await Execution.find(
    { dedupHash: { $in: hashes } },
    { dedupHash: 1 },
  ).lean();

  const existingHashSet = new Set(existingRecords.map((r) => r.dedupHash));

  const toInsert = executions.filter((e) => !existingHashSet.has(e.dedupHash));
  const skippedCount = executions.length - toInsert.length;

  let insertedCount = 0;
  if (toInsert.length > 0) {
    const inserted = await Execution.insertMany(toInsert, { ordered: false });
    insertedCount = inserted.length;
  }

  return {
    success: true,
    importBatchId,
    totalParsed: executions.length,
    importedCount: insertedCount,
    skippedCount,
    reportSummary: summary,
    errors,
  };
}
