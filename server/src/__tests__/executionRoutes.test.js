import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import ExcelJS from 'exceljs';
import app from '../index.js';
import * as authService from '../services/authService.js';
import * as importService from '../services/executionImportService.js';
import * as matchingService from '../services/matchingService.js';
import * as multiLegService from '../services/multiLegService.js';
import User from '../models/User.js';

describe('Executions API Routes', () => {
  const dummyUser = {
    _id: '507f1f77bcf86cd799439011',
    email: 'trader@example.com',
    name: 'Test Trader',
    toSafeObject() {
      return { id: this._id, email: this.email, name: this.name };
    },
  };

  const validToken = authService.generateToken(dummyUser);

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects unauthenticated import with 401', async () => {
    const res = await request(app).post('/api/executions/import');
    expect(res.status).toBe(401);
  });

  it('returns 400 when file is missing in authenticated request', async () => {
    vi.spyOn(User, 'findById').mockResolvedValue(dummyUser);

    const res = await request(app)
      .post('/api/executions/import')
      .set('Authorization', `Bearer ${validToken}`);

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/No file uploaded/i);
  });

  it('successfully processes upload and returns deduplicated count', async () => {
    vi.spyOn(User, 'findById').mockResolvedValue(dummyUser);
    vi.spyOn(importService, 'importExecutionsService').mockResolvedValue({
      success: true,
      importBatchId: 'test-batch-1',
      totalParsed: 50,
      importedCount: 50,
      skippedCount: 0,
      reportSummary: { totalChargesPaise: 164186, realisedPnlPaise: -113625 },
      errors: [],
    });
    vi.spyOn(matchingService, 'matchUserExecutionsService').mockResolvedValue({
      tradesCreated: 25,
      tradesUpdated: 0,
      lotMatchesCreated: 25,
      totalProcessed: 50,
    });
    vi.spyOn(multiLegService, 'syncUserMultiLegGroupsService').mockResolvedValue({
      detectedCount: 4,
      groups: [],
    });

    const res = await request(app)
      .post('/api/executions/import')
      .set('Authorization', `Bearer ${validToken}`)
      .attach('file', Buffer.from('Scrip Name,Quantity\nNIFTY,65'), 'groww.csv');

    expect(res.status).toBe(200);
    expect(res.body.result.importedCount).toBe(50);
    expect(res.body.result.reportSummary.realisedPnlPaise).toBe(-113625);
    expect(res.body.result.matchResult.tradesCreated).toBe(25);
  });

  it('rejects unsupported file extensions (.txt) with 400', async () => {
    vi.spyOn(User, 'findById').mockResolvedValue(dummyUser);

    const res = await request(app)
      .post('/api/executions/import')
      .set('Authorization', `Bearer ${validToken}`)
      .attach('file', Buffer.from('hello world'), 'notes.txt');

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/Unsupported file format/i);
  });

  it('rejects corrupted .xlsx uploads cleanly with 400', async () => {
    vi.spyOn(User, 'findById').mockResolvedValue(dummyUser);

    const res = await request(app)
      .post('/api/executions/import')
      .set('Authorization', `Bearer ${validToken}`)
      .attach('file', Buffer.from('not-a-valid-xlsx-zip'), 'broken.xlsx');

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/Invalid or corrupted \.xlsx/i);
  });

  it('parses valid .xlsx workbook via ExcelJS and converts rows to CSV', async () => {
    vi.spyOn(User, 'findById').mockResolvedValue(dummyUser);

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('F&O P&L');
    sheet.addRow(['Scrip Name', 'Quantity', 'Buy Date', 'Buy Value', 'Sell Date', 'Sell Value']);
    sheet.addRow(['NIFTY 25000 CE', 65, '13-10-2026', 9750, '13-10-2026', 16250]);
    const xlsxBuffer = Buffer.from(await workbook.xlsx.writeBuffer());

    const importSpy = vi.spyOn(importService, 'importExecutionsService').mockResolvedValue({
      success: true,
      importBatchId: 'xlsx-batch-1',
      totalParsed: 2,
      importedCount: 2,
      skippedCount: 0,
      reportSummary: { totalChargesPaise: 5300, realisedPnlPaise: 650000 },
      errors: [],
    });
    vi.spyOn(matchingService, 'matchUserExecutionsService').mockResolvedValue({
      tradesCreated: 1,
      tradesUpdated: 0,
      lotMatchesCreated: 1,
      totalProcessed: 2,
    });
    vi.spyOn(multiLegService, 'syncUserMultiLegGroupsService').mockResolvedValue({
      detectedCount: 0,
      groups: [],
    });

    const res = await request(app)
      .post('/api/executions/import')
      .set('Authorization', `Bearer ${validToken}`)
      .attach('file', xlsxBuffer, 'groww-report.xlsx');

    expect(res.status).toBe(200);
    expect(importSpy).toHaveBeenCalledTimes(1);
    const callArg = importSpy.mock.calls[0][0];
    expect(callArg.fileContent).toContain('Scrip Name,Quantity,Buy Date,Buy Value,Sell Date,Sell Value');
    expect(callArg.fileContent).toContain('NIFTY 25000 CE,65,13-10-2026,9750,13-10-2026,16250');
  });
});
