import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEMO_ALERTS,
  DEMO_BUSES,
  DEMO_ROUTES,
  DEMO_SCHEDULES,
  DEMO_STOPS,
} from '../../src/data/demo/demoData';
import {
  analyzeImportFile,
  applyFieldMapping,
  buildExportFilename,
  computeBackupChecksum,
  computeRecordDiffs,
  createFullApplicationBackup,
  exportRecordsToCsv,
  filterDatasetForExport,
  generateErrorReportCsv,
  MAX_IMPORT_FILE_SIZE_BYTES,
  MAX_IMPORT_RECORDS,
  parseCsvWithHeaders,
  sanitizeCsvFormulaCell,
  suggestFieldMappings,
  validateFullBackupForRestore,
  validateImportDataset,
} from '../../src/lib/importExport';

const BASE_EXISTING_IDS = {
  stops: new Set(DEMO_STOPS.map((s) => s.id)),
  routes: new Set(DEMO_ROUTES.map((r) => r.id)),
  buses: new Set(DEMO_BUSES.map((b) => b.id)),
  schedules: new Set(DEMO_SCHEDULES.map((s) => s.id)),
  alerts: new Set(DEMO_ALERTS.map((a) => a.id)),
};

test('CSV Parser: handles UTF-8 BOM, Marathi/Hindi Unicode, quoted commas, and escaped quotes', () => {
  const csvWithBomAndQuotes =
    '\uFEFFid,name,nameMr,nameHi,latitude,longitude,address,active,verificationStatus\n' +
    'KMT-STOP-901,"Mahalaxmi Temple, North Gate",महालक्ष्मी मंदिर (उत्तर द्वार),महालक्ष्मी मंदिर,16.6951,74.2228,"Near ""Main"" Arch, Kolhapur",true,verified';

  const parsed = parseCsvWithHeaders(csvWithBomAndQuotes);
  assert.equal(parsed.headers[0], 'id');
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.rows[0].id, 'KMT-STOP-901');
  assert.equal(parsed.rows[0].name, 'Mahalaxmi Temple, North Gate');
  assert.equal(parsed.rows[0].nameMr, 'महालक्ष्मी मंदिर (उत्तर द्वार)');
  assert.equal(parsed.rows[0].nameHi, 'महालक्ष्मी मंदिर');
  assert.equal(parsed.rows[0].address, 'Near "Main" Arch, Kolhapur');
});

test('Smart File Analysis & Field Mapping: maps custom column names and flags oversized or empty files', () => {
  const emptyRes = analyzeImportFile('buses', 'empty.csv', '   ');
  assert.equal(emptyRes.detectedFormat, 'invalid');
  assert.ok(emptyRes.parseError?.includes('empty'));

  const oversizedRes = analyzeImportFile(
    'buses',
    'huge.csv',
    'id,vehicleNumber,displayName\n1,2,3',
    MAX_IMPORT_FILE_SIZE_BYTES + 100
  );
  assert.equal(oversizedRes.detectedFormat, 'invalid');
  assert.ok(oversizedRes.parseError?.includes('exceeds maximum allowed size'));

  const customBusCsv = [
    'Bus ID,Bus Number,Display Name,Assigned Routes,Seats,Legacy Extra Column',
    'KMT-BUS-77,MH-09-CV-7777,Kolhapur Express 77,DEMO-ROUTE-01,45,ignore-me',
  ].join('\n');

  const analysis = analyzeImportFile('buses', 'custom-buses.csv', customBusCsv);
  assert.equal(analysis.parseError, null);
  assert.equal(analysis.suggestedMapping['Bus ID'], 'id');
  assert.equal(analysis.suggestedMapping['Bus Number'], 'vehicleNumber');
  assert.equal(analysis.suggestedMapping['Display Name'], 'displayName');
  assert.equal(analysis.suggestedMapping['Assigned Routes'], 'routeIds');
  assert.equal(analysis.suggestedMapping['Seats'], 'capacity');
  assert.equal(analysis.suggestedMapping['Legacy Extra Column'], '__ignore__');

  const mapped = applyFieldMapping(analysis.rawRows[0], analysis.suggestedMapping);
  assert.equal(mapped.id, 'KMT-BUS-77');
  assert.equal(mapped.vehicleNumber, 'MH-09-CV-7777');
  assert.equal('Legacy Extra Column' in mapped, false);
});

test('Validation Engine: validates JSON and CSV, catches invalid JSON, missing fields, bad coordinates, and broken references', () => {
  // 1. Invalid JSON
  const badJsonPreview = validateImportDataset('stops', 'bad.json', '{broken json', BASE_EXISTING_IDS);
  assert.equal(badJsonPreview.canCommit, false);
  assert.equal(badJsonPreview.summary.errors, 1);

  // 2. Valid JSON import
  const validBusJson = JSON.stringify([
    {
      id: 'KMT-BUS-500',
      vehicleNumber: 'MH-09-AB-5000',
      displayName: 'City Shuttle 500',
      routeIds: ['DEMO-ROUTE-01'],
      active: true,
      trackingEnabled: true,
      capacity: 40,
    },
  ]);
  const validJsonPreview = validateImportDataset('buses', 'buses.json', validBusJson, BASE_EXISTING_IDS);
  assert.equal(validJsonPreview.canCommit, true);
  assert.equal(validJsonPreview.summary.valid, 1);
  assert.equal(validJsonPreview.summary.toCreate, 1);

  // 3. Invalid coordinates, missing required fields, and in-file duplicates
  const mixedStopsCsv = [
    'id,name,nameMr,nameHi,latitude,longitude,active',
    'KMT-STOP-OK,Valid Stop,वैध थांबा,वैध स्टॉप,16.705,74.243,true',
    'KMT-STOP-OK,Duplicate Stop,दुहेरी,दोहरा,16.705,74.243,true',
    'KMT-STOP-BAD-LAT,Bad Latitude,अवैध,अवैध,145.0,74.243,true',
    ',Missing ID Stop,आयडी नाही,आईडी नहीं,16.705,74.243,true',
  ].join('\n');

  const stopsPreview = validateImportDataset('stops', 'stops.csv', mixedStopsCsv, BASE_EXISTING_IDS);
  assert.equal(stopsPreview.summary.total, 4);
  assert.equal(stopsPreview.summary.valid, 1);
  assert.equal(stopsPreview.summary.errors, 3);

  // 4. Broken foreign-key relationship in routes & buses
  const brokenRouteJson = JSON.stringify([
    {
      id: 'KMT-ROUTE-BROKEN',
      routeNumber: 'R-99',
      name: 'Broken Route',
      nameMr: 'खंडित मार्ग',
      nameHi: 'खंडित मार्ग',
      originStopId: 'DEMO-STOP-01',
      destinationStopId: 'NON-EXISTENT-STOP-99',
      orderedStopIds: ['DEMO-STOP-01', 'NON-EXISTENT-STOP-99'],
      estimatedDurationMinutes: 25,
      serviceDays: ['weekday'],
    },
  ]);
  const brokenRoutePreview = validateImportDataset(
    'routes',
    'broken-route.json',
    brokenRouteJson,
    BASE_EXISTING_IDS
  );
  assert.equal(brokenRoutePreview.canCommit, false);
  assert.ok(
    brokenRoutePreview.issues.some(
      (i) => i.field === 'orderedStopIds' && i.message.includes('NON-EXISTENT-STOP-99')
    )
  );
});

test('Import Strategies & Field Diffs: enforces add_only, update_only, upsert, and replace modes accurately', () => {
  const existingStopsMap = new Map(
    DEMO_STOPS.map((s) => [s.id, s as unknown as Record<string, unknown>])
  );

  const payload = JSON.stringify([
    {
      id: 'DEMO-STOP-01', // Exists in DB
      name: 'Central Bus Stand (Updated Terminal)',
      nameMr: 'मध्यवर्ती बस स्थानक (सुधारित)',
      nameHi: 'केंद्रीय बस स्टैंड (अपडेटेड)',
      latitude: 16.7028,
      longitude: 74.2417,
      active: true,
      verificationStatus: 'verified',
    },
    {
      id: 'KMT-STOP-NEW-88', // New stop
      name: 'New Circuit House Stop',
      nameMr: 'नवीन सर्किट हाऊस थांबा',
      nameHi: 'नया सर्किट हाउस स्टॉप',
      latitude: 16.7112,
      longitude: 74.2511,
      active: true,
      verificationStatus: 'verified',
    },
  ]);

  // Mode A: add_only -> skips DEMO-STOP-01, creates KMT-STOP-NEW-88
  const addOnlyPreview = validateImportDataset('stops', 'stops.json', payload, BASE_EXISTING_IDS, {
    strategy: 'add_only',
    existingRecordsById: existingStopsMap,
  });
  assert.equal(addOnlyPreview.summary.toCreate, 1);
  assert.equal(addOnlyPreview.summary.toUpdate, 0);
  assert.equal(addOnlyPreview.summary.skipped, 1);
  assert.equal(addOnlyPreview.validRecords.length, 1);

  // Mode B: update_only -> updates DEMO-STOP-01, skips KMT-STOP-NEW-88
  const updateOnlyPreview = validateImportDataset('stops', 'stops.json', payload, BASE_EXISTING_IDS, {
    strategy: 'update_only',
    existingRecordsById: existingStopsMap,
  });
  assert.equal(updateOnlyPreview.summary.toCreate, 0);
  assert.equal(updateOnlyPreview.summary.toUpdate, 1);
  assert.equal(updateOnlyPreview.summary.skipped, 1);
  assert.equal(updateOnlyPreview.validRecords.length, 1);
  assert.ok(updateOnlyPreview.rows[0].diffs.some((d) => d.field === 'name'));

  // Mode C: upsert -> creates 1, updates 1
  const upsertPreview = validateImportDataset('stops', 'stops.json', payload, BASE_EXISTING_IDS, {
    strategy: 'upsert',
    existingRecordsById: existingStopsMap,
  });
  assert.equal(upsertPreview.summary.toCreate, 1);
  assert.equal(upsertPreview.summary.toUpdate, 1);
  assert.equal(upsertPreview.validRecords.length, 2);

  // Mode D: replace -> marks remaining (DEMO_STOPS.length - 1) existing records for deletion
  const replacePreview = validateImportDataset('stops', 'stops.json', payload, BASE_EXISTING_IDS, {
    strategy: 'replace',
    existingRecordsById: existingStopsMap,
  });
  assert.equal(replacePreview.summary.toDeleteInReplace, DEMO_STOPS.length - 1);
});

test('Export Engine: preserves Unicode, filters datasets, and prevents Spreadsheet Formula Injection', () => {
  // Formula injection sanitization
  assert.equal(sanitizeCsvFormulaCell('=CMD("calc")'), '\'=CMD("calc")');
  assert.equal(sanitizeCsvFormulaCell('+SUM(A1:A2)'), "'+SUM(A1:A2)");
  assert.equal(sanitizeCsvFormulaCell('@IMPORTXML()'), "'@IMPORTXML()");
  assert.equal(sanitizeCsvFormulaCell('-HYPERLINK()'), "'-HYPERLINK()");
  // Negative coordinate numbers must NOT be prefixed with a quote
  assert.equal(sanitizeCsvFormulaCell('-16.7028'), '-16.7028');

  const maliciousRecord = [
    {
      id: 'STOP-INJECT',
      name: '=1+1',
      nameMr: 'कसबा बावडा',
      nameHi: 'कसबा बावड़ा',
      latitude: -16.7028,
      longitude: 74.2417,
    },
  ];
  const csvOut = exportRecordsToCsv(maliciousRecord, {includeUtf8Bom: true});
  assert.ok(csvOut.startsWith('\uFEFF'));
  assert.ok(csvOut.includes("'=1+1"));
  assert.ok(csvOut.includes('कसबा बावडा'));
  assert.ok(csvOut.includes('-16.7028'));

  // Filtering
  const filteredStops = filterDatasetForExport(
    DEMO_STOPS as unknown as Record<string, unknown>[],
    {searchQuery: 'Rankala', activeOnly: true}
  );
  assert.equal(filteredStops.length, 1);

  // Filename formatting
  const fname = buildExportFilename('buses', 'json', new Date('2026-11-30T10:00:00.000Z'));
  assert.equal(fname, 'KMT_Saarthi_Buses_2026-11-30.json');
});

test('Full Backup & Restore Engine: verifies metadata, schemaVersion, checksum integrity, and restore modes', () => {
  const datasets = {
    stops: DEMO_STOPS,
    routes: DEMO_ROUTES,
    buses: DEMO_BUSES,
    schedules: DEMO_SCHEDULES.slice(0, 15),
    alerts: DEMO_ALERTS,
  };

  const backup = createFullApplicationBackup(datasets, 'admin@kmt.gov.in');
  assert.equal(backup.metadata.application, 'KMT Saarthi');
  assert.equal(backup.metadata.schemaVersion, '1.0');
  assert.equal(backup.metadata.formatVersion, 1);
  assert.equal(backup.metadata.checksum, computeBackupChecksum(datasets));

  // 1. Valid backup passes validation
  const validReport = validateFullBackupForRestore(JSON.stringify(backup), datasets, 'upsert');
  assert.equal(validReport.valid, true);
  assert.equal(validReport.errors.length, 0);

  // 2. Ordinary JSON array is rejected as a full backup
  const arrayReport = validateFullBackupForRestore(JSON.stringify(DEMO_STOPS), datasets, 'upsert');
  assert.equal(arrayReport.valid, false);
  assert.ok(arrayReport.errors[0].includes('not a structured KMT Saarthi backup'));

  // 3. Unsupported schema version is rejected
  const badVersionBackup = {
    ...backup,
    metadata: {...backup.metadata, schemaVersion: '9.9'},
  };
  const versionReport = validateFullBackupForRestore(
    JSON.stringify(badVersionBackup),
    datasets,
    'upsert'
  );
  assert.equal(versionReport.valid, false);
  assert.ok(versionReport.errors.some((e) => e.includes('Unsupported backup schema version')));

  // 4. Checksum tampering triggers warning
  const tamperedChecksumBackup = {
    ...backup,
    metadata: {...backup.metadata, checksum: 'fnv1a-0000000000000000'},
  };
  const tamperedReport = validateFullBackupForRestore(
    JSON.stringify(tamperedChecksumBackup),
    datasets,
    'upsert'
  );
  assert.equal(tamperedReport.valid, true);
  assert.ok(tamperedReport.warnings.some((w) => w.includes('checksum mismatch')));

  // 5. Error report CSV generator produces valid rows
  const errCsv = generateErrorReportCsv([
    {
      row: 12,
      recordId: 'ROUTE-99',
      field: 'originStopId',
      severity: 'error',
      message: 'Row 12: Route ID is missing.',
      originalValue: '=BAD',
    },
  ]);
  assert.ok(errCsv.includes('Row 12: Route ID is missing.'));
  assert.ok(errCsv.includes("'=BAD"));
});
