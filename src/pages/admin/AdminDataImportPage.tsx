import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Database,
  Download,
  FileCheck2,
  FileJson,
  FileSpreadsheet,
  Filter,
  History,
  Layers,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useTransit} from '../../context/TransitContext';
import {
  analyzeImportFile,
  buildExportFilename,
  createFullApplicationBackup,
  DEFAULT_IMPORT_BATCH_SIZE,
  ENTITY_FIELD_DEFINITIONS,
  exportRecordsToCsv,
  filterDatasetForExport,
  generateErrorReportCsv,
  MAX_IMPORT_FILE_SIZE_BYTES,
  MAX_IMPORT_RECORDS,
  validateFullBackupForRestore,
  validateImportDataset,
  type BackupValidationReport,
  type DuplicateHandling,
  type ExportFilterOptions,
  type FileAnalysisResult,
  type ImportEntityType,
  type ImportPreviewResult,
  type ImportValidationIssue,
} from '../../lib/importExport';
import {formatIstTimestamp} from '../../lib/time';
import type {
  DataOperationRecord,
  FullApplicationBackup,
  ImportRecord,
  ImportStrategy,
  RecordValidationStatus,
  VerificationStatus,
} from '../../models/types';

type ActiveSectionTab = 'import' | 'export' | 'backup' | 'history';

const ENTITY_LABELS: Record<ImportEntityType, string> = {
  stops: 'Bus Stops',
  routes: 'Routes',
  buses: 'Buses',
  schedules: 'Timetables & Schedules',
  alerts: 'Service Alerts',
};

const SAMPLE_TEMPLATES: Record<ImportEntityType, string> = {
  stops: `id,name,nameMr,nameHi,latitude,longitude,address,active,verificationStatus
KMT-STOP-101,Kasba Bawada Gate,कसबा बावडा गेट,कसबा बावड़ा गेट,16.7274,74.2435,Kasba Bawada Main Road,true,verified
KMT-STOP-102,Tararani Chowk,ताराराणी चौक,तारारानी चौक,16.7095,74.2442,Station Road Junction,true,verified`,
  routes: `id,routeNumber,name,nameMr,nameHi,originStopId,destinationStopId,orderedStopIds,estimatedDurationMinutes,serviceDays,operatingStatus,verificationStatus
KMT-ROUTE-101,R-18,CBS toRankala Express,सीबीएस ते रंकाळा एक्सप्रेस,सीबीएस से रंकाला एक्सप्रेस,DEMO-STOP-01,DEMO-STOP-05,DEMO-STOP-01|DEMO-STOP-03|DEMO-STOP-05,22,weekday|weekend,active,verified`,
  buses: `id,vehicleNumber,displayName,routeIds,active,trackingEnabled,capacity
KMT-BUS-101,MH-09-CV-4410,KMT City Feeder 101,DEMO-ROUTE-01,true,true,44`,
  schedules: `id,routeId,stopId,tripId,departureTime,serviceDayType,effectiveFrom,effectiveUntil,active
KMT-SCH-101,DEMO-ROUTE-01,DEMO-STOP-01,KMT-TRIP-MORN-01,07:45,weekday,2026-01-01,2027-12-31,true`,
  alerts: `id,title,titleMr,titleHi,description,descriptionMr,descriptionHi,severity,affectedRouteIds,affectedStopIds,status
KMT-ALERT-101,Festival Extra Departures,सणानिमित्त अतिरिक्त बस फेऱ्या,त्योहार विशेष अतिरिक्त बस सेवाएं,Extra KMT departures scheduled from Central Bus Stand every 15 minutes.,मध्यवर्ती बस स्थानकावरून दर १५ मिनिटांनी अतिरिक्त बस फेऱ्या.,केंद्रीय बस स्टैंड से हर 15 मिनट में अतिरिक्त बस सेवाएं।,information,DEMO-ROUTE-01,DEMO-STOP-01,active`,
};

const CUSTOM_HEADER_TEMPLATES: Record<ImportEntityType, string> = {
  stops: `Stop ID,Stop Name,Marathi Name,Hindi Name,Lat,Lng,Landmark,Enabled
KMT-STOP-201,Shahupuri 4th Lane,शाहूपुरी ४ थी गल्ली,शाहूपुरी चौथी गली,16.7031,74.2392,Near Trade Center,true`,
  routes: `Route ID,Line Code,Route Name,Marathi Name,Hindi Name,Origin,Destination,Stop Sequence,Duration
KMT-ROUTE-201,R-25,CBS to Rajarampuri Link,सीबीएस ते राजारामपुरी,सीबीएस से राजारामपुरी,DEMO-STOP-01,DEMO-STOP-06,DEMO-STOP-01|DEMO-STOP-02|DEMO-STOP-06,18`,
  buses: `Bus ID,Bus Number,Display Name,Assigned Routes,Seats
KMT-BUS-201,MH-09-EM-8821,Kolhapur Smart Coach 201,DEMO-ROUTE-01,48`,
  schedules: `Schedule ID,Route ID,Stop ID,Trip,Departure,Day Type
KMT-SCH-201,DEMO-ROUTE-01,DEMO-STOP-01,TRIP-EVE-201,18:30,weekday`,
  alerts: `Alert ID,Headline,Marathi Title,Hindi Title,Details,Marathi Description,Hindi Description,Level
KMT-ALERT-201,Mahalaxmi Temple Corridor Diversion,महालक्ष्मी मंदिर परिसर वाहतूक बदल,महालक्ष्मी मंदिर मार्ग परिवर्तन,Buses diverted via Bindu Chowk during evening hours.,संध्याकाळी बिंदू चौकामार्गे बस वळवण्यात आल्या आहेत.,शाम के समय बसें बिंदु चौक से होकर चलेंगी।,minor`,
};

interface ImportExecutionSummary {
  status: 'completed' | 'completed_with_errors' | 'failed';
  importType: ImportEntityType;
  fileName: string;
  strategy: ImportStrategy;
  startedAt: string;
  completedAt: string;
  totalProcessed: number;
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
  failedCount: number;
  warningCount: number;
  issues: ImportValidationIssue[];
  failedRecords: {id: string; reason: string; record: Record<string, unknown>}[];
}

export const AdminDataImportPage: React.FC = () => {
  const {adminFetch, admin} = useAuth();
  const {stops, routes, buses, schedules, alerts, refreshTransitData} = useTransit();

  // Primary module navigation
  const [activeTab, setActiveTab] = useState<ActiveSectionTab>('import');

  // Operation history & server recovery state
  const [operationsHistory, setOperationsHistory] = useState<DataOperationRecord[]>([]);
  const [legacyHistory, setLegacyHistory] = useState<ImportRecord[]>([]);
  const [hasRecoverySnapshot, setHasRecoverySnapshot] = useState(false);
  const [lastRecoverySnapshotAt, setLastRecoverySnapshotAt] = useState<string | null>(null);
  const [recoveryBackupObject, setRecoveryBackupObject] = useState<FullApplicationBackup | null>(null);

  // ---------------- IMPORT STATE ----------------
  const [importType, setImportType] = useState<ImportEntityType>('stops');
  const [verificationStatus, setVerificationStatus] = useState<VerificationStatus>('unverified');
  const [sourceDescription, setSourceDescription] = useState('');
  const [strategy, setStrategy] = useState<ImportStrategy>('upsert');
  const [duplicateHandling, setDuplicateHandling] = useState<DuplicateHandling>('update');

  const [fileName, setFileName] = useState('');
  const [fileSizeBytes, setFileSizeBytes] = useState(0);
  const [rawContent, setRawContent] = useState('');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [showRawEditor, setShowRawEditor] = useState(false);

  const [analysis, setAnalysis] = useState<FileAnalysisResult | null>(null);
  const [fieldMapping, setFieldMapping] = useState<Record<string, string>>({});
  const [savedMappings, setSavedMappings] = useState<Record<string, Record<string, string>>>({});
  const [excludedRows, setExcludedRows] = useState<Set<number>>(new Set());
  const [expandedRowNumber, setExpandedRowNumber] = useState<number | null>(null);

  // Preview filters & pagination
  const [previewSearch, setPreviewSearch] = useState('');
  const [previewStatusFilter, setPreviewStatusFilter] = useState<RecordValidationStatus | 'ALL'>('ALL');
  const [previewPage, setPreviewPage] = useState(1);
  const PREVIEW_PAGE_SIZE = 15;

  // Confirmation & live batch execution
  const [confirmImportOpen, setConfirmImportOpen] = useState(false);
  const [replaceConfirmPhrase, setReplaceConfirmPhrase] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{
    percent: number;
    currentBatch: number;
    totalBatches: number;
    processed: number;
    total: number;
    created: number;
    updated: number;
    skipped: number;
    failed: number;
  } | null>(null);
  const [completionReport, setCompletionReport] = useState<ImportExecutionSummary | null>(null);
  const [feedback, setFeedback] = useState<{type: 'ok' | 'err' | 'warn'; text: string} | null>(null);

  // ---------------- EXPORT STATE ----------------
  const [selectedExportDatasets, setSelectedExportDatasets] = useState<Set<ImportEntityType>>(
    new Set(['stops'])
  );
  const [exportFormat, setExportFormat] = useState<'csv' | 'json'>('csv');
  const [exportActiveOnly, setExportActiveOnly] = useState(false);
  const [exportVerificationFilter, setExportVerificationFilter] = useState<VerificationStatus | 'all'>('all');
  const [exportSearchQuery, setExportSearchQuery] = useState('');
  const [exportIncludeMetadata, setExportIncludeMetadata] = useState(false);
  const [exportPrettyJson, setExportPrettyJson] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

  // ---------------- BACKUP & RESTORE STATE ----------------
  const [isGeneratingBackup, setIsGeneratingBackup] = useState(false);
  const [lastGeneratedBackup, setLastGeneratedBackup] = useState<FullApplicationBackup | null>(null);
  const [restoreFileName, setRestoreFileName] = useState('');
  const [restoreRawContent, setRestoreRawContent] = useState('');
  const [restoreStrategy, setRestoreStrategy] = useState<ImportStrategy>('upsert');
  const [restoreSelectedDatasets, setRestoreSelectedDatasets] = useState<Set<ImportEntityType>>(
    new Set(['stops', 'routes', 'buses', 'schedules', 'alerts'])
  );
  const [restoreConfirmOpen, setRestoreConfirmOpen] = useState(false);
  const [restoreConfirmPhrase, setRestoreConfirmPhrase] = useState('');
  const [isRestoring, setIsRestoring] = useState(false);

  // ---------------- HISTORY FILTER STATE ----------------
  const [historyTypeFilter, setHistoryTypeFilter] = useState<'all' | 'import' | 'export' | 'backup' | 'restore'>('all');
  const [historySearch, setHistorySearch] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const restoreFileInputRef = useRef<HTMLInputElement | null>(null);

  const existingIds = useMemo(
    () => ({
      stops: new Set(stops.map((s) => s.id)),
      routes: new Set(routes.map((r) => r.id)),
      buses: new Set(buses.map((b) => b.id)),
      schedules: new Set(schedules.map((s) => s.id)),
      alerts: new Set(alerts.map((a) => a.id)),
    }),
    [stops, routes, buses, schedules, alerts]
  );

  const existingRecordsById = useMemo(() => {
    const datasetMap: Record<ImportEntityType, Record<string, unknown>[]> = {
      stops: stops as unknown as Record<string, unknown>[],
      routes: routes as unknown as Record<string, unknown>[],
      buses: buses as unknown as Record<string, unknown>[],
      schedules: schedules as unknown as Record<string, unknown>[],
      alerts: alerts as unknown as Record<string, unknown>[],
    };
    const list = datasetMap[importType] ?? [];
    return new Map(list.map((r) => [String(r.id), r]));
  }, [stops, routes, buses, schedules, alerts, importType]);

  const loadOperationHistory = useCallback(async () => {
    try {
      const res = await adminFetch('/api/admin/operations');
      if (res.ok) {
        const data = (await res.json()) as {
          operationsHistory?: DataOperationRecord[];
          importsHistory?: ImportRecord[];
          hasRecoverySnapshot?: boolean;
          lastRecoverySnapshotAt?: string | null;
          recoverySnapshot?: FullApplicationBackup | null;
        };
        setOperationsHistory(data.operationsHistory ?? []);
        setLegacyHistory(data.importsHistory ?? []);
        setHasRecoverySnapshot(Boolean(data.hasRecoverySnapshot));
        setLastRecoverySnapshotAt(data.lastRecoverySnapshotAt ?? null);
        setRecoveryBackupObject(data.recoverySnapshot ?? null);
      }
    } catch {
      // Ignore network hiccup
    }
  }, [adminFetch]);

  useEffect(() => {
    void loadOperationHistory();
  }, [loadOperationHistory]);

  // Synchronize duplicateHandling with strategy changes
  useEffect(() => {
    if (strategy === 'add_only') {
      setDuplicateHandling('skip');
    } else if (strategy === 'update_only' || strategy === 'replace') {
      setDuplicateHandling('update');
    }
  }, [strategy]);

  // Analyze file content whenever rawContent, fileName, or importType changes
  useEffect(() => {
    if (!rawContent.trim()) {
      setAnalysis(null);
      setFieldMapping({});
      setExcludedRows(new Set());
      return;
    }
    const res = analyzeImportFile(importType, fileName || `upload-${importType}.csv`, rawContent, fileSizeBytes || undefined);
    setAnalysis(res);
    const saved = savedMappings[importType];
    if (saved && res.headers.every((h) => h in saved)) {
      setFieldMapping(saved);
    } else {
      setFieldMapping(res.suggestedMapping);
    }
    setExcludedRows(new Set());
    setPreviewPage(1);
  }, [rawContent, fileName, fileSizeBytes, importType, savedMappings]);

  // Compute live validation preview from analyzed file + current fieldMapping + strategy
  const preview: ImportPreviewResult | null = useMemo(() => {
    if (!rawContent.trim() || !analysis || analysis.parseError) return null;
    return validateImportDataset(
      importType,
      fileName || `upload-${importType}.csv`,
      rawContent,
      existingIds,
      {
        fieldMapping,
        strategy,
        duplicateHandling,
        existingRecordsById,
        excludedRowNumbers: excludedRows,
      }
    );
  }, [
    rawContent,
    analysis,
    importType,
    fileName,
    existingIds,
    fieldMapping,
    strategy,
    duplicateHandling,
    existingRecordsById,
    excludedRows,
  ]);

  const filteredPreviewRows = useMemo(() => {
    if (!preview) return [];
    return preview.rows.filter((row) => {
      if (previewStatusFilter !== 'ALL' && row.status !== previewStatusFilter) {
        return false;
      }
      if (previewSearch.trim().length > 0) {
        const q = previewSearch.trim().toLowerCase();
        const hay = `${row.recordId} ${JSON.stringify(row.mappedRow)} ${row.issues.map((i) => i.message).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [preview, previewStatusFilter, previewSearch]);

  const totalPreviewPages = Math.max(1, Math.ceil(filteredPreviewRows.length / PREVIEW_PAGE_SIZE));
  const paginatedPreviewRows = useMemo(() => {
    const start = (previewPage - 1) * PREVIEW_PAGE_SIZE;
    return filteredPreviewRows.slice(start, start + PREVIEW_PAGE_SIZE);
  }, [filteredPreviewRows, previewPage]);

  const triggerDownload = (downloadName: string, content: string, mime: string) => {
    const blob = new Blob([content], {type: mime});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = downloadName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const processSelectedFile = async (file: File) => {
    setFeedback(null);
    setCompletionReport(null);

    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.csv') && !lower.endsWith('.json')) {
      setFeedback({
        type: 'err',
        text: `Unsupported file type "${file.name}". Please upload a valid .csv or .json file.`,
      });
      return;
    }

    if (file.size > MAX_IMPORT_FILE_SIZE_BYTES) {
      setFeedback({
        type: 'err',
        text: `File "${file.name}" (${(file.size / (1024 * 1024)).toFixed(2)} MB) exceeds the 5 MB safety limit.`,
      });
      return;
    }

    const text = await file.text();
    setFileName(file.name);
    setFileSizeBytes(file.size);
    setRawContent(text);
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processSelectedFile(file);
  };

  const handleDropFile = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await processSelectedFile(file);
  };

  const handleClearFile = () => {
    setFileName('');
    setFileSizeBytes(0);
    setRawContent('');
    setAnalysis(null);
    setFieldMapping({});
    setExcludedRows(new Set());
    setCompletionReport(null);
    setFeedback(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleLoadSample = (customHeaders = false) => {
    const content = customHeaders
      ? CUSTOM_HEADER_TEMPLATES[importType]
      : SAMPLE_TEMPLATES[importType];
    const name = customHeaders
      ? `custom-mapped-${importType}.csv`
      : `sample-${importType}.csv`;
    setFileName(name);
    setFileSizeBytes(new TextEncoder().encode(content).length);
    setRawContent(content);
    setCompletionReport(null);
    setFeedback(null);
  };

  const handleSaveFieldMapping = () => {
    setSavedMappings((prev) => ({
      ...prev,
      [importType]: {...fieldMapping},
    }));
    setFeedback({
      type: 'ok',
      text: `Saved column mapping template for ${ENTITY_LABELS[importType]} in this session.`,
    });
  };

  const toggleExcludeRow = (rowNum: number) => {
    setExcludedRows((prev) => {
      const next = new Set(prev);
      if (next.has(rowNum)) next.delete(rowNum);
      else next.add(rowNum);
      return next;
    });
  };

  // Execute chunked batch import
  const executeBatchImport = async (recordsToCommit: Record<string, unknown>[]) => {
    setConfirmImportOpen(false);
    setReplaceConfirmPhrase('');
    if (!preview || recordsToCommit.length === 0) return;

    setIsImporting(true);
    setFeedback(null);
    const startedAt = new Date().toISOString();

    const batches: Record<string, unknown>[][] = [];
    for (let i = 0; i < recordsToCommit.length; i += DEFAULT_IMPORT_BATCH_SIZE) {
      batches.push(recordsToCommit.slice(i, i + DEFAULT_IMPORT_BATCH_SIZE));
    }

    let totalCreated = 0;
    let totalUpdated = 0;
    let totalSkipped = preview.summary.skipped;
    let totalFailed = preview.summary.errors;
    const accumulatedFailures: {id: string; reason: string; record: Record<string, unknown>}[] = [];

    setImportProgress({
      percent: 0,
      currentBatch: 1,
      totalBatches: batches.length,
      processed: 0,
      total: recordsToCommit.length,
      created: 0,
      updated: 0,
      skipped: totalSkipped,
      failed: totalFailed,
    });

    for (let bIdx = 0; bIdx < batches.length; bIdx++) {
      const batch = batches[bIdx];
      try {
        const res = await adminFetch('/api/admin/import', {
          method: 'POST',
          body: JSON.stringify({
            importType: preview.importType,
            fileName: preview.fileName,
            fileFormat: preview.detectedFormat,
            sourceDescription: sourceDescription.trim() || undefined,
            verificationStatus,
            strategy,
            batchIndex: bIdx,
            totalBatches: batches.length,
            warningCount: preview.summary.warnings,
            skippedInPreviewCount: bIdx === batches.length - 1 ? preview.summary.skipped : 0,
            records: batch,
          }),
        });

        const data = (await res.json()) as ImportRecord & {
          error?: string;
          failedRecords?: {id: string; reason: string; record: Record<string, unknown>}[];
        };

        if (!res.ok) {
          totalFailed += batch.length;
          for (const rec of batch) {
            accumulatedFailures.push({
              id: String(rec.id ?? 'UNKNOWN'),
              reason: data.error || `Batch ${bIdx + 1} failed (HTTP ${res.status})`,
              record: rec,
            });
          }
        } else {
          totalCreated += data.createdCount ?? data.importedCount ?? 0;
          totalUpdated += data.updatedCount ?? 0;
          totalSkipped += data.skippedCount
            ? data.skippedCount - (bIdx === batches.length - 1 ? preview.summary.skipped : 0)
            : 0;
          totalFailed += data.rejectedCount ?? 0;
          if (Array.isArray(data.failedRecords)) {
            accumulatedFailures.push(...data.failedRecords);
          }
        }
      } catch (err) {
        totalFailed += batch.length;
        for (const rec of batch) {
          accumulatedFailures.push({
            id: String(rec.id ?? 'UNKNOWN'),
            reason: err instanceof Error ? err.message : 'Network error during batch write',
            record: rec,
          });
        }
      }

      const processedSoFar = Math.min(recordsToCommit.length, (bIdx + 1) * DEFAULT_IMPORT_BATCH_SIZE);
      setImportProgress({
        percent: Math.round((processedSoFar / recordsToCommit.length) * 100),
        currentBatch: bIdx + 1,
        totalBatches: batches.length,
        processed: processedSoFar,
        total: recordsToCommit.length,
        created: totalCreated,
        updated: totalUpdated,
        skipped: totalSkipped,
        failed: totalFailed,
      });
    }

    const completedAt = new Date().toISOString();
    await refreshTransitData();
    await loadOperationHistory();
    setIsImporting(false);

    const status =
      totalFailed > 0 && totalCreated + totalUpdated === 0
        ? 'failed'
        : totalFailed > 0
          ? 'completed_with_errors'
          : 'completed';

    setCompletionReport({
      status,
      importType: preview.importType,
      fileName: preview.fileName,
      strategy,
      startedAt,
      completedAt,
      totalProcessed: preview.totalRows,
      createdCount: totalCreated,
      updatedCount: totalUpdated,
      skippedCount: totalSkipped,
      failedCount: totalFailed,
      warningCount: preview.summary.warnings,
      issues: [
        ...preview.issues,
        ...accumulatedFailures.map((f, idx) => ({
          row: idx + 1,
          recordId: f.id,
          field: 'server_commit',
          severity: 'error' as const,
          message: f.reason,
        })),
      ],
      failedRecords: accumulatedFailures,
    });
  };

  // ---------------- EXPORT LOGIC ----------------
  const exportFilterOptions: ExportFilterOptions = useMemo(
    () => ({
      activeOnly: exportActiveOnly,
      verificationStatus: exportVerificationFilter,
      searchQuery: exportSearchQuery,
      includeMetadata: exportIncludeMetadata,
      prettyJson: exportPrettyJson,
    }),
    [
      exportActiveOnly,
      exportVerificationFilter,
      exportSearchQuery,
      exportIncludeMetadata,
      exportPrettyJson,
    ]
  );

  const exportPreviewStats = useMemo(() => {
    const datasetMap: Record<ImportEntityType, Record<string, unknown>[]> = {
      stops: stops as unknown as Record<string, unknown>[],
      routes: routes as unknown as Record<string, unknown>[],
      buses: buses as unknown as Record<string, unknown>[],
      schedules: schedules as unknown as Record<string, unknown>[],
      alerts: alerts as unknown as Record<string, unknown>[],
    };

    const selectedList = Array.from(selectedExportDatasets);
    const countsByDataset: Record<string, number> = {};
    let totalRecords = 0;
    let estimatedBytes = 0;

    for (const ds of selectedList) {
      const filtered = filterDatasetForExport(datasetMap[ds] ?? [], exportFilterOptions);
      countsByDataset[ds] = filtered.length;
      totalRecords += filtered.length;
      estimatedBytes += JSON.stringify(filtered).length;
    }

    const fileCategory =
      selectedList.length === 1 ? selectedList[0] : 'Multi_Export';
    const targetFileName = buildExportFilename(fileCategory, exportFormat);

    return {
      selectedList,
      countsByDataset,
      totalRecords,
      estimatedBytes,
      targetFileName,
    };
  }, [
    stops,
    routes,
    buses,
    schedules,
    alerts,
    selectedExportDatasets,
    exportFilterOptions,
    exportFormat,
  ]);

  const toggleExportDataset = (ds: ImportEntityType) => {
    setSelectedExportDatasets((prev) => {
      const next = new Set(prev);
      if (next.has(ds)) {
        if (next.size > 1) next.delete(ds);
      } else {
        next.add(ds);
      }
      return next;
    });
  };

  const handleSelectAllExportDatasets = () => {
    setSelectedExportDatasets(new Set(['stops', 'routes', 'buses', 'schedules', 'alerts']));
  };

  const handleExecuteExport = async () => {
    if (exportPreviewStats.selectedList.length === 0) return;
    setIsExporting(true);
    setFeedback(null);

    try {
      const res = await adminFetch('/api/admin/export', {
        method: 'POST',
        body: JSON.stringify({
          datasets: exportPreviewStats.selectedList,
          fileName: exportPreviewStats.targetFileName,
          format: exportFormat,
          filters: exportFilterOptions,
        }),
      });

      if (!res.ok) {
        const errData = (await res.json()) as {error?: string};
        throw new Error(errData.error || `Export failed (HTTP ${res.status})`);
      }

      const data = (await res.json()) as {
        datasets: Record<ImportEntityType, Record<string, unknown>[]>;
        totalRecords: number;
        exportedAt: string;
      };

      if (exportFormat === 'json') {
        const payload =
          exportPreviewStats.selectedList.length === 1
            ? data.datasets[exportPreviewStats.selectedList[0]]
            : {
                exportedAt: data.exportedAt,
                totalRecords: data.totalRecords,
                datasets: data.datasets,
              };
        const jsonString = exportPrettyJson
          ? JSON.stringify(payload, null, 2)
          : JSON.stringify(payload);
        triggerDownload(exportPreviewStats.targetFileName, jsonString, 'application/json;charset=utf-8');
      } else {
        // For CSV: download each selected dataset as an individual RFC-4180 UTF-8 CSV file
        for (const ds of exportPreviewStats.selectedList) {
          const rows = data.datasets[ds] ?? [];
          const csvContent = exportRecordsToCsv(rows, {
            includeMetadata: exportIncludeMetadata,
            includeUtf8Bom: true,
          });
          const dsFileName = buildExportFilename(ds, 'csv');
          triggerDownload(dsFileName, csvContent, 'text/csv;charset=utf-8');
        }
      }

      await loadOperationHistory();
      setFeedback({
        type: 'ok',
        text: `Exported ${data.totalRecords} record(s) across ${exportPreviewStats.selectedList.join(', ')} as ${exportFormat.toUpperCase()}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to complete export.',
      });
    } finally {
      setIsExporting(false);
    }
  };

  // ---------------- BACKUP & RESTORE LOGIC ----------------
  const handleGenerateFullBackup = async () => {
    setIsGeneratingBackup(true);
    setFeedback(null);
    try {
      const res = await adminFetch('/api/admin/backup', {
        method: 'POST',
      });
      if (!res.ok) {
        throw new Error(`Failed to generate backup (HTTP ${res.status})`);
      }
      const data = (await res.json()) as {backup: FullApplicationBackup};
      setLastGeneratedBackup(data.backup);
      const backupFileName = buildExportFilename('Full_Backup', 'json');
      triggerDownload(
        backupFileName,
        JSON.stringify(data.backup, null, 2),
        'application/json;charset=utf-8'
      );
      await loadOperationHistory();
      setFeedback({
        type: 'ok',
        text: `Full application backup downloaded (${backupFileName}, checksum ${data.backup.metadata.checksum}).`,
      });
    } catch {
      // Fallback to client-assembled snapshot if offline
      const localBackup = createFullApplicationBackup(
        {stops, routes, buses, schedules, alerts},
        admin?.email
      );
      setLastGeneratedBackup(localBackup);
      const backupFileName = buildExportFilename('Full_Backup', 'json');
      triggerDownload(
        backupFileName,
        JSON.stringify(localBackup, null, 2),
        'application/json;charset=utf-8'
      );
      setFeedback({
        type: 'ok',
        text: `Generated full backup (${backupFileName}).`,
      });
    } finally {
      setIsGeneratingBackup(false);
    }
  };

  const handleRestoreFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoreFileName(file.name);
    const text = await file.text();
    setRestoreRawContent(text);
    setFeedback(null);
  };

  const handleLoadCurrentAsRestorePreview = () => {
    const sampleBackup =
      lastGeneratedBackup ??
      recoveryBackupObject ??
      createFullApplicationBackup({stops, routes, buses, schedules, alerts}, admin?.email);
    setRestoreFileName(buildExportFilename('Full_Backup', 'json'));
    setRestoreRawContent(JSON.stringify(sampleBackup, null, 2));
    setFeedback(null);
  };

  const restoreValidation: BackupValidationReport | null = useMemo(() => {
    if (!restoreRawContent.trim()) return null;
    return validateFullBackupForRestore(
      restoreRawContent,
      {stops, routes, buses, schedules, alerts},
      restoreStrategy
    );
  }, [restoreRawContent, stops, routes, buses, schedules, alerts, restoreStrategy]);

  const toggleRestoreDataset = (ds: ImportEntityType) => {
    setRestoreSelectedDatasets((prev) => {
      const next = new Set(prev);
      if (next.has(ds)) {
        if (next.size > 1) next.delete(ds);
      } else {
        next.add(ds);
      }
      return next;
    });
  };

  const handleExecuteRestore = async () => {
    setRestoreConfirmOpen(false);
    setRestoreConfirmPhrase('');
    if (!restoreValidation || !restoreValidation.valid) return;

    setIsRestoring(true);
    setFeedback(null);
    try {
      const res = await adminFetch('/api/admin/restore', {
        method: 'POST',
        body: JSON.stringify({
          fileName: restoreFileName || 'KMT_Saarthi_Backup.json',
          strategy: restoreStrategy,
          selectedDatasets: Array.from(restoreSelectedDatasets),
          backupContent: restoreRawContent,
        }),
      });
      const data = (await res.json()) as {operation?: DataOperationRecord; error?: string};
      if (!res.ok) {
        throw new Error(data.error || `Restore failed (HTTP ${res.status})`);
      }
      await refreshTransitData();
      await loadOperationHistory();
      setFeedback({
        type: 'ok',
        text: data.operation?.summary || 'Backup restored successfully.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Backup restoration failed.',
      });
    } finally {
      setIsRestoring(false);
    }
  };

  // Filtered operation history
  const combinedHistory = useMemo(() => {
    const list: DataOperationRecord[] = [...operationsHistory];
    const seenIds = new Set(list.map((o) => o.id));
    for (const imp of legacyHistory) {
      if (!seenIds.has(imp.id)) {
        list.push({
          id: imp.id,
          operationType: 'import',
          datasets: [imp.importType === 'multi' || imp.importType === 'backup' ? 'routes' : imp.importType],
          fileName: imp.fileName,
          fileFormat: imp.fileFormat ?? (imp.fileName.endsWith('.json') ? 'json' : 'csv'),
          adminEmail: imp.importingAdmin,
          startedAt: imp.importedAt,
          completedAt: imp.completedAt ?? imp.importedAt,
          status: imp.status ?? 'completed',
          processedCount: imp.importedCount + imp.rejectedCount,
          createdCount: imp.createdCount ?? imp.importedCount,
          updatedCount: imp.updatedCount ?? 0,
          skippedCount: imp.skippedCount ?? 0,
          failedCount: imp.rejectedCount,
          warningCount: imp.warningCount ?? 0,
          strategy: imp.strategy ?? 'upsert',
          summary:
            imp.sourceDescription ||
            `Imported ${imp.importedCount} ${imp.importType} record(s) from ${imp.fileName}`,
        });
      }
    }
    return list.filter((item) => {
      if (historyTypeFilter !== 'all' && item.operationType !== historyTypeFilter) return false;
      if (historySearch.trim()) {
        const q = historySearch.trim().toLowerCase();
        const text = `${item.id} ${item.fileName} ${item.adminEmail} ${item.summary} ${item.datasets.join(' ')}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [operationsHistory, legacyHistory, historyTypeFilter, historySearch]);

  // Step status helper for the multi-step import bar
  const currentImportStep = useMemo(() => {
    if (completionReport) return 5;
    if (isImporting) return 4;
    if (preview && preview.canCommit) return 3;
    if (analysis && !analysis.parseError) return 2;
    return 1;
  }, [analysis, preview, isImporting, completionReport]);

  const fieldDefinitions = ENTITY_FIELD_DEFINITIONS[importType];

  return (
    <div className="space-y-6">
      {/* Page Header & Dataset Summary Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-[#E9E9EC] pb-5">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#202124] tracking-tight">
            Data Management
          </h2>
          <p className="text-xs sm:text-sm text-[#6B7280] mt-1">
            Safely import, export, and back up your transport data.
          </p>
        </div>

        {/* Live Dataset Inventory Strip */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#6B7280] bg-white border border-[#E9E9EC] rounded-[14px] px-4 py-2.5">
          <span className="font-semibold text-[#202124] flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5 text-[#D92332]" aria-hidden="true" />
            Active Store:
          </span>
          <span className="tabular-nums">
            <strong className="text-[#202124]">{stops.length}</strong> Stops
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            <strong className="text-[#202124]">{routes.length}</strong> Routes
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            <strong className="text-[#202124]">{buses.length}</strong> Buses
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            <strong className="text-[#202124]">{schedules.length}</strong> Schedules
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            <strong className="text-[#202124]">{alerts.length}</strong> Alerts
          </span>
        </div>
      </div>

      {/* Segmented Navigation Bar */}
      <div
        role="tablist"
        aria-label="Data management operations"
        className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-[16px] bg-white border border-[#E9E9EC] w-fit"
      >
        {(
          [
            {id: 'import', label: 'Import Data', icon: Upload},
            {id: 'export', label: 'Export Data', icon: Download},
            {id: 'backup', label: 'Backup & Restore', icon: RotateCcw},
            {id: 'history', label: `Operation History (${combinedHistory.length})`, icon: History},
          ] as {id: ActiveSectionTab; label: string; icon: React.ComponentType<{className?: string}>}[]
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setActiveTab(tab.id);
                setFeedback(null);
              }}
              className={`inline-flex items-center gap-2 rounded-[12px] px-4 py-2.5 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[42px] ${
                active
                  ? 'bg-[#D92332] text-white shadow-xs'
                  : 'text-[#6B7280] hover:text-[#202124] hover:bg-[#FAFAFA]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`flex items-start justify-between gap-3 rounded-[14px] px-4 py-3 text-xs sm:text-sm font-medium border ${
            feedback.type === 'ok'
              ? 'bg-[#E9F7EF] border-[#B7E1CD] text-[#166534]'
              : feedback.type === 'warn'
                ? 'bg-[#FEF6E6] border-[#F6D79A] text-[#9C650C]'
                : 'bg-[#FFF0F1] border-[#F5C2C7] text-[#B91F2C]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs underline opacity-80 hover:opacity-100 shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* =====================================================================
          TAB 1: MULTI-STEP IMPORT WORKFLOW
         ===================================================================== */}
      {activeTab === 'import' && (
        <div className="space-y-6">
          {/* Workflow Stepper */}
          <div className="rounded-[18px] border border-[#E9E9EC] bg-white p-4 sm:p-5">
            <ol className="grid grid-cols-1 sm:grid-cols-5 gap-3">
              {[
                {step: 1, title: '1. Select & Upload', sub: 'Category & CSV/JSON file'},
                {step: 2, title: '2. Analyze & Map', sub: 'Headers & schema mapping'},
                {step: 3, title: '3. Validate & Preview', sub: 'Diffs & reference checks'},
                {step: 4, title: '4. Strategy & Commit', sub: 'Batch database execution'},
                {step: 5, title: '5. Completion Report', sub: 'Audit & error downloads'},
              ].map((item) => {
                const isDone = currentImportStep > item.step;
                const isCurrent = currentImportStep === item.step;
                return (
                  <li
                    key={item.step}
                    className={`rounded-[12px] border px-3.5 py-2.5 transition-colors ${
                      isCurrent
                        ? 'border-[#D92332] bg-[#FFF0F1]/60 text-[#202124]'
                        : isDone
                          ? 'border-[#B7E1CD] bg-[#E9F7EF]/40 text-[#166534]'
                          : 'border-[#E9E9EC] bg-[#FAFAFA] text-[#6B7280]'
                    }`}
                  >
                    <p className="text-xs font-bold whitespace-nowrap">{item.title}</p>
                    <p className="text-[11px] opacity-80 mt-0.5 truncate">{item.sub}</p>
                  </li>
                );
              })}
            </ol>
          </div>

          {/* Step 1: Select Data Category & Upload File */}
          <section className="rounded-[18px] border border-[#E9E9EC] bg-white p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#202124]">
                  Step 1 — Select Dataset &amp; Upload File
                </h3>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Supported formats: UTF-8 CSV (.csv) and JSON (.json). Max file size: 5 MB · Max records per batch run: {MAX_IMPORT_RECORDS.toLocaleString()}.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleLoadSample(false)}
                  className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#E9E9EC] bg-[#FAFAFA] px-3 py-2 text-xs font-semibold text-[#202124] hover:border-[#D92332] hover:text-[#D92332] transition-colors whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#D92332]" aria-hidden="true" />
                  Load Standard {importType.toUpperCase()} Sample
                </button>
                <button
                  type="button"
                  onClick={() => handleLoadSample(true)}
                  className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#E9E9EC] bg-[#FAFAFA] px-3 py-2 text-xs font-semibold text-[#202124] hover:border-[#D92332] hover:text-[#D92332] transition-colors whitespace-nowrap"
                >
                  <Layers className="w-3.5 h-3.5 text-[#D92332]" aria-hidden="true" />
                  Load Custom-Header Sample
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="imp-category" className="block text-xs font-semibold text-[#202124] mb-1.5">
                  Target Transport Dataset
                </label>
                <select
                  id="imp-category"
                  value={importType}
                  onChange={(e) => {
                    setImportType(e.target.value as ImportEntityType);
                    setCompletionReport(null);
                  }}
                  className="w-full rounded-[12px] border border-[#E9E9EC] bg-white px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[#202124] focus:border-[#D92332] focus:outline-none min-h-[42px]"
                >
                  <option value="stops">Bus Stops ({stops.length} existing)</option>
                  <option value="routes">Routes ({routes.length} existing)</option>
                  <option value="buses">Buses ({buses.length} existing)</option>
                  <option value="schedules">Timetables &amp; Schedules ({schedules.length} existing)</option>
                  <option value="alerts">Service Alerts ({alerts.length} existing)</option>
                </select>
              </div>

              <div>
                <label htmlFor="imp-verification" className="block text-xs font-semibold text-[#202124] mb-1.5">
                  Verification Status Tag
                </label>
                <select
                  id="imp-verification"
                  value={verificationStatus}
                  onChange={(e) => setVerificationStatus(e.target.value as VerificationStatus)}
                  className="w-full rounded-[12px] border border-[#E9E9EC] bg-white px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[#202124] focus:border-[#D92332] focus:outline-none min-h-[42px]"
                >
                  <option value="unverified">Unverified (Default for external files)</option>
                  <option value="verified">Verified Official KMT Source</option>
                  <option value="demo">Demo / Test Tag</option>
                </select>
              </div>

              <div>
                <label htmlFor="imp-provenance" className="block text-xs font-semibold text-[#202124] mb-1.5">
                  Provenance / Source Reference
                </label>
                <input
                  id="imp-provenance"
                  type="text"
                  value={sourceDescription}
                  onChange={(e) => setSourceDescription(e.target.value)}
                  placeholder="e.g., KMT Traffic Dept Timetable Circular 2026"
                  className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3.5 py-2.5 text-xs sm:text-sm text-[#202124] focus:border-[#D92332] focus:outline-none min-h-[42px]"
                />
              </div>
            </div>

            {/* Drag-and-Drop File Upload Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFile(true);
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={(e) => void handleDropFile(e)}
              className={`rounded-[16px] border-2 border-dashed p-6 text-center transition-colors ${
                isDraggingFile
                  ? 'border-[#D92332] bg-[#FFF0F1]/50'
                  : 'border-[#E9E9EC] bg-[#FAFAFA] hover:border-[#D92332]/50'
              }`}
            >
              <input
                ref={fileInputRef}
                id="file-upload-input"
                type="file"
                accept=".csv,.json,text/csv,application/json"
                onChange={(e) => void handleFileInputChange(e)}
                className="sr-only"
              />

              {!rawContent.trim() ? (
                <div className="space-y-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#FFF0F1] text-[#D92332] flex items-center justify-center mx-auto">
                    <Upload className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-[#202124]">
                      Drag and drop your CSV or JSON file here
                    </p>
                    <p className="text-xs text-[#6B7280]">
                      Supports Marathi (मराठी), Hindi (हिन्दी), and English UTF-8 text · Up to 5 MB
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                    <label
                      htmlFor="file-upload-input"
                      className="inline-flex items-center gap-2 rounded-[12px] bg-[#D92332] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#B91F2C] cursor-pointer transition-colors min-h-[42px]"
                    >
                      <Upload className="w-4 h-4" aria-hidden="true" />
                      Browse CSV / JSON File
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowRawEditor((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#E9E9EC] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#202124] hover:border-[#D92332] transition-colors min-h-[42px]"
                    >
                      {showRawEditor ? 'Hide Raw Payload Editor' : 'Paste Raw CSV / JSON'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-left bg-white border border-[#E9E9EC] rounded-[14px] p-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#FFF0F1] text-[#D92332] flex items-center justify-center shrink-0">
                      {analysis?.detectedFormat === 'json' || analysis?.detectedFormat === 'backup' ? (
                        <FileJson className="w-5 h-5" aria-hidden="true" />
                      ) : (
                        <FileSpreadsheet className="w-5 h-5" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#202124] truncate">
                        {fileName || `pasted-${importType}-payload`}
                      </p>
                      <p className="text-xs text-[#6B7280] tabular-nums">
                        Format: {analysis?.detectedFormat.toUpperCase() ?? 'CSV'} · Size:{' '}
                        {((fileSizeBytes || new TextEncoder().encode(rawContent).length) / 1024).toFixed(1)} KB ·{' '}
                        {analysis?.rawRows.length ?? 0} row(s) detected
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <label
                      htmlFor="file-upload-input"
                      className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#E9E9EC] bg-[#FAFAFA] px-3 py-2 text-xs font-semibold text-[#202124] hover:border-[#D92332] cursor-pointer transition-colors"
                    >
                      Replace File
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowRawEditor((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#E9E9EC] bg-[#FAFAFA] px-3 py-2 text-xs font-semibold text-[#202124] hover:border-[#D92332] transition-colors"
                    >
                      {showRawEditor ? 'Hide Source' : 'Inspect Source'}
                    </button>
                    <button
                      type="button"
                      onClick={handleClearFile}
                      aria-label="Remove selected file"
                      className="inline-flex items-center gap-1 rounded-[10px] border border-[#F5C2C7] bg-[#FFF0F1] px-3 py-2 text-xs font-semibold text-[#B91F2C] hover:bg-[#D92332] hover:text-white transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Remove
                    </button>
                  </div>
                </div>
              )}
            </div>

            {showRawEditor && (
              <div className="space-y-1.5">
                <label htmlFor="raw-import-textarea" className="block text-xs font-semibold text-[#202124]">
                  Raw CSV or JSON Payload (UTF-8)
                </label>
                <textarea
                  id="raw-import-textarea"
                  rows={5}
                  value={rawContent}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!fileName) setFileName(`manual-${importType}.csv`);
                    setFileSizeBytes(new TextEncoder().encode(val).length);
                    setRawContent(val);
                    setCompletionReport(null);
                  }}
                  placeholder="Paste CSV or JSON content here..."
                  className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white p-3 text-xs font-mono tabular-nums text-[#202124] focus:border-[#D92332] focus:outline-none"
                />
              </div>
            )}

            {analysis?.parseError && (
              <div
                role="alert"
                className="rounded-[14px] border border-[#F5C2C7] bg-[#FFF0F1] p-4 flex items-start gap-3 text-xs sm:text-sm text-[#B91F2C]"
              >
                <XCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-bold">File Structure Error</p>
                  <p className="mt-0.5">{analysis.parseError}</p>
                </div>
              </div>
            )}
          </section>

          {/* Step 2: Smart File Analysis & Field Mapping */}
          {analysis && !analysis.parseError && analysis.headers.length > 0 && (
            <section className="rounded-[18px] border border-[#E9E9EC] bg-white p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-[#202124]">
                    Step 2 — Smart File Analysis &amp; Field Mapping
                  </h3>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    Verify how uploaded columns map to KMT Saarthi {ENTITY_LABELS[importType]} schema fields. Unneeded columns can be ignored.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSaveFieldMapping}
                  className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#E9E9EC] bg-[#FAFAFA] px-3 py-2 text-xs font-semibold text-[#202124] hover:border-[#D92332] hover:text-[#D92332] transition-colors"
                >
                  <FileCheck2 className="w-3.5 h-3.5 text-[#D92332]" aria-hidden="true" />
                  Save Reusable Mapping
                </button>
              </div>

              <div className="overflow-x-auto rounded-[14px] border border-[#E9E9EC]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#E9E9EC] bg-[#FAFAFA] text-[#6B7280]">
                      <th className="py-2.5 px-3.5 font-semibold">Uploaded Column</th>
                      <th className="py-2.5 px-3.5 font-semibold">Sample Values from File</th>
                      <th className="py-2.5 px-3.5 font-semibold">Mapped Application Field</th>
                      <th className="py-2.5 px-3.5 font-semibold">Requirement</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E9E9EC]">
                    {analysis.headers.map((header) => {
                      const mappedTarget = fieldMapping[header] ?? '__ignore__';
                      const targetDef = fieldDefinitions.find((d) => d.key === mappedTarget);
                      const samples = analysis.sampleValues[header] ?? [];
                      return (
                        <tr key={header} className="hover:bg-[#FAFAFA]">
                          <td className="py-2.5 px-3.5 font-mono font-semibold text-[#202124]">
                            {header}
                          </td>
                          <td className="py-2.5 px-3.5 text-[#6B7280] font-mono truncate max-w-xs">
                            {samples.length > 0 ? samples.join(' · ') : '(empty)'}
                          </td>
                          <td className="py-2.5 px-3.5">
                            <select
                              aria-label={`Map column ${header}`}
                              value={mappedTarget}
                              onChange={(e) => {
                                const val = e.target.value;
                                setFieldMapping((prev) => ({
                                  ...prev,
                                  [header]: val,
                                }));
                              }}
                              className={`w-full max-w-xs rounded-[10px] border px-2.5 py-1.5 text-xs font-medium focus:outline-none ${
                                mappedTarget === '__ignore__'
                                  ? 'border-[#E9E9EC] bg-[#FAFAFA] text-[#6B7280]'
                                  : 'border-[#E9E9EC] bg-white text-[#202124] focus:border-[#D92332]'
                              }`}
                            >
                              <option value="__ignore__">— Ignore Column —</option>
                              {fieldDefinitions.map((def) => (
                                <option key={def.key} value={def.key}>
                                  {def.label} ({def.key}){def.required ? ' *' : ''}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2.5 px-3.5 text-[#6B7280]">
                            {targetDef ? (
                              <span>
                                {targetDef.required ? (
                                  <strong className="text-[#D92332]">Required</strong>
                                ) : (
                                  'Optional'
                                )}{' '}
                                · {targetDef.type}
                              </span>
                            ) : (
                              <span>Ignored</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Step 3: Import Strategy & Duplicate Handling */}
          {preview && (
            <section className="rounded-[18px] border border-[#E9E9EC] bg-white p-5 sm:p-6 space-y-5">
              <div>
                <h3 className="text-base font-bold text-[#202124]">
                  Step 3 — Choose Import Strategy &amp; Duplicate Policy
                </h3>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Control how new records, existing matching IDs, and duplicates are handled before writing to the database.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {(
                  [
                    {
                      id: 'add_only',
                      title: 'Mode A — Add New Only',
                      desc: 'Create only records that do not exist yet. Existing IDs are safely skipped.',
                    },
                    {
                      id: 'update_only',
                      title: 'Mode B — Update Existing',
                      desc: 'Update records matching existing IDs while preserving unrelated fields. Skip unknown IDs.',
                    },
                    {
                      id: 'upsert',
                      title: 'Mode C — Add and Update',
                      desc: 'Insert new records and update matching existing records. Recommended for standard updates.',
                    },
                    {
                      id: 'replace',
                      title: 'Mode D — Replace Dataset',
                      desc: `Replace all ${ENTITY_LABELS[importType]} with this file. Requires explicit confirmation.`,
                    },
                  ] as {id: ImportStrategy; title: string; desc: string}[]
                ).map((mode) => {
                  const selected = strategy === mode.id;
                  const isDestructive = mode.id === 'replace';
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setStrategy(mode.id)}
                      className={`text-left rounded-[14px] border p-4 transition-all flex flex-col justify-between gap-2 ${
                        selected
                          ? isDestructive
                            ? 'border-[#D92332] bg-[#FFF0F1] ring-1 ring-[#D92332]'
                            : 'border-[#D92332] bg-[#FFF0F1]/40 ring-1 ring-[#D92332]'
                          : 'border-[#E9E9EC] bg-[#FAFAFA] hover:bg-white hover:border-[#D92332]/40'
                      }`}
                    >
                      <div className="space-y-1">
                        <p className="text-xs sm:text-sm font-bold text-[#202124]">{mode.title}</p>
                        <p className="text-xs text-[#6B7280] leading-relaxed">{mode.desc}</p>
                      </div>
                      <span className="text-[11px] font-semibold text-[#D92332]">
                        {selected ? 'Selected strategy' : 'Select mode'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Destructive Replace Warning Box */}
              {strategy === 'replace' && (
                <div
                  role="alert"
                  className="rounded-[14px] border border-[#F5C2C7] bg-[#FFF0F1] p-4 space-y-2 text-xs text-[#B91F2C]"
                >
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Destructive Dataset Replacement Selected</span>
                  </div>
                  <p>
                    Mode D will remove all existing <strong>{ENTITY_LABELS[importType]}</strong> records not present in this upload (
                    <strong className="tabular-nums">{preview.summary.toDeleteInReplace}</strong> existing record(s) will be deleted) and replace them with the{' '}
                    <strong className="tabular-nums">{preview.validRecords.length}</strong> valid record(s) in this file. Unrelated collections will not be affected.
                  </p>
                  <p className="font-semibold">
                    Recommendation: Download a Full Application Backup before proceeding. The server will also capture an automatic pre-replace recovery snapshot.
                  </p>
                </div>
              )}
            </section>
          )}

          {/* Step 4: Validation Summary & Comprehensive Record Preview Table */}
          {preview && (
            <section className="rounded-[18px] border border-[#E9E9EC] bg-white p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-[#202124]">
                    Step 4 — Validation Results &amp; Change Preview
                  </h3>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    File: <span className="font-mono text-[#202124]">{preview.fileName}</span> · Format:{' '}
                    <span className="uppercase font-semibold">{preview.detectedFormat}</span> · Category:{' '}
                    <span className="font-semibold text-[#202124]">{ENTITY_LABELS[preview.importType]}</span>
                  </p>
                </div>

                {/* Primary Commit Trigger */}
                <div className="flex flex-wrap items-center gap-2.5">
                  {preview.issues.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        triggerDownload(
                          `KMT_Saarthi_Validation_Issues_${preview.importType}.csv`,
                          generateErrorReportCsv(preview.issues),
                          'text/csv;charset=utf-8'
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] px-3.5 py-2.5 text-xs font-semibold text-[#202124] hover:border-[#D92332] transition-colors min-h-[42px]"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      Download Validation Issues ({preview.issues.length})
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={!preview.canCommit || isImporting}
                    onClick={() => setConfirmImportOpen(true)}
                    className="inline-flex items-center gap-2 rounded-[12px] bg-[#D92332] disabled:bg-[#E9E9EC] disabled:text-[#6B7280] px-5 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-[#B91F2C] transition-colors min-h-[44px]"
                  >
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    <span>
                      Confirm &amp; Execute Import ({preview.validRecords.length} Record
                      {preview.validRecords.length === 1 ? '' : 's'})
                    </span>
                  </button>
                </div>
              </div>

              {/* Validation & Planned Change Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 text-xs tabular-nums">
                <div className="rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] p-3">
                  <p className="text-[#6B7280]">Total Rows</p>
                  <p className="text-lg font-bold text-[#202124] mt-0.5">{preview.summary.total}</p>
                </div>
                <div className="rounded-[12px] border border-[#B7E1CD] bg-[#E9F7EF]/40 p-3">
                  <p className="text-[#166534]">Valid</p>
                  <p className="text-lg font-bold text-[#166534] mt-0.5">{preview.summary.valid}</p>
                </div>
                <div className="rounded-[12px] border border-[#F6D79A] bg-[#FEF6E6]/50 p-3">
                  <p className="text-[#9C650C]">Warnings</p>
                  <p className="text-lg font-bold text-[#9C650C] mt-0.5">{preview.summary.warnings}</p>
                </div>
                <div className="rounded-[12px] border border-[#F5C2C7] bg-[#FFF0F1]/60 p-3">
                  <p className="text-[#B91F2C]">Errors</p>
                  <p className="text-lg font-bold text-[#B91F2C] mt-0.5">{preview.summary.errors}</p>
                </div>
                <div className="rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] p-3">
                  <p className="text-[#6B7280]">Duplicates</p>
                  <p className="text-lg font-bold text-[#202124] mt-0.5">{preview.summary.duplicates}</p>
                </div>
                <div className="rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] p-3">
                  <p className="text-[#6B7280]">To Create</p>
                  <p className="text-lg font-bold text-[#166534] mt-0.5">+{preview.summary.toCreate}</p>
                </div>
                <div className="rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] p-3">
                  <p className="text-[#6B7280]">To Update</p>
                  <p className="text-lg font-bold text-[#D97706] mt-0.5">{preview.summary.toUpdate}</p>
                </div>
                <div className="rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] p-3">
                  <p className="text-[#6B7280]">Skipped</p>
                  <p className="text-lg font-bold text-[#6B7280] mt-0.5">{preview.summary.skipped}</p>
                </div>
              </div>

              {/* Search & Validation Status Filter Controls */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    type="search"
                    value={previewSearch}
                    onChange={(e) => {
                      setPreviewSearch(e.target.value);
                      setPreviewPage(1);
                    }}
                    placeholder="Search preview rows by ID, name, or validation message..."
                    aria-label="Search preview rows"
                    className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white pl-9 pr-3.5 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none min-h-[38px]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1 bg-[#FAFAFA] p-1 rounded-[12px] border border-[#E9E9EC]">
                  {(['ALL', 'VALID', 'WARNING', 'DUPLICATE', 'ERROR', 'SKIPPED'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        setPreviewStatusFilter(st);
                        setPreviewPage(1);
                      }}
                      className={`rounded-[8px] px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        previewStatusFilter === st
                          ? 'bg-white text-[#202124] shadow-2xs border border-[#E9E9EC]'
                          : 'text-[#6B7280] hover:text-[#202124]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {/* Record Preview & Diff Table */}
              <div className="overflow-x-auto rounded-[14px] border border-[#E9E9EC]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#E9E9EC] bg-[#FAFAFA] text-[#6B7280]">
                      <th className="py-2.5 px-3 font-semibold w-10">Inc.</th>
                      <th className="py-2.5 px-3 font-semibold w-14">Row</th>
                      <th className="py-2.5 px-3 font-semibold">Record ID</th>
                      <th className="py-2.5 px-3 font-semibold">Status</th>
                      <th className="py-2.5 px-3 font-semibold">Planned Action</th>
                      <th className="py-2.5 px-3 font-semibold">Summary / Validation Issues / Field Diffs</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Inspect</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E9E9EC]">
                    {paginatedPreviewRows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-6 text-center text-[#6B7280]">
                          No rows match the selected filter criteria.
                        </td>
                      </tr>
                    ) : (
                      paginatedPreviewRows.map((row) => {
                        const isExpanded = expandedRowNumber === row.rowNumber;
                        const isExcluded = excludedRows.has(row.rowNumber);
                        return (
                          <React.Fragment key={row.rowNumber}>
                            <tr className="hover:bg-[#FAFAFA]">
                              <td className="py-2.5 px-3">
                                <input
                                  type="checkbox"
                                  checked={!isExcluded && row.status !== 'ERROR'}
                                  disabled={row.status === 'ERROR' && !isExcluded}
                                  onChange={() => toggleExcludeRow(row.rowNumber)}
                                  aria-label={`Include row ${row.rowNumber}`}
                                  className="rounded border-[#E9E9EC] text-[#D92332] focus:ring-[#D92332]"
                                />
                              </td>
                              <td className="py-2.5 px-3 font-mono tabular-nums text-[#6B7280]">
                                #{row.rowNumber}
                              </td>
                              <td className="py-2.5 px-3 font-mono font-semibold text-[#202124]">
                                {row.recordId}
                              </td>
                              <td className="py-2.5 px-3 font-semibold">
                                <span
                                  className={
                                    row.status === 'VALID'
                                      ? 'text-[#166534]'
                                      : row.status === 'ERROR'
                                        ? 'text-[#B91F2C]'
                                        : row.status === 'WARNING' || row.status === 'DUPLICATE'
                                          ? 'text-[#9C650C]'
                                          : 'text-[#6B7280]'
                                  }
                                >
                                  {row.status}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 font-medium capitalize text-[#202124]">
                                {row.plannedAction}
                              </td>
                              <td className="py-2.5 px-3 text-[#6B7280] max-w-lg">
                                {row.issues.length > 0 ? (
                                  <span className="text-[#B91F2C] font-medium">
                                    {row.issues.map((i) => i.message).join(' · ')}
                                  </span>
                                ) : row.diffs.length > 0 ? (
                                  <span className="text-[#9C650C]">
                                    {row.diffs.length} field change(s):{' '}
                                    {row.diffs
                                      .slice(0, 2)
                                      .map((d) => `${d.field}: "${d.currentValue}" → "${d.importedValue}"`)
                                      .join(' · ')}
                                  </span>
                                ) : (
                                  <span className="truncate block max-w-md">
                                    {String(
                                      row.normalizedRecord?.name ??
                                        row.normalizedRecord?.displayName ??
                                        row.normalizedRecord?.title ??
                                        row.normalizedRecord?.departureTime ??
                                        'Ready to import'
                                    )}
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedRowNumber(isExpanded ? null : row.rowNumber)
                                  }
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#D92332] hover:underline"
                                >
                                  {isExpanded ? (
                                    <>
                                      Hide <ChevronDown className="w-3.5 h-3.5" />
                                    </>
                                  ) : (
                                    <>
                                      Details <ChevronRight className="w-3.5 h-3.5" />
                                    </>
                                  )}
                                </button>
                              </td>
                            </tr>

                            {isExpanded && (
                              <tr className="bg-[#FAFAFA]">
                                <td colSpan={7} className="p-4 space-y-3">
                                  {row.issues.length > 0 && (
                                    <div className="space-y-1">
                                      <p className="text-xs font-bold text-[#B91F2C]">
                                        Validation Diagnostics
                                      </p>
                                      <ul className="list-disc pl-5 space-y-0.5 text-xs text-[#B91F2C]">
                                        {row.issues.map((iss, i) => (
                                          <li key={i}>
                                            <strong>Field "{iss.field}"</strong> ({iss.severity}): {iss.message}
                                          </li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}

                                  {row.diffs.length > 0 && (
                                    <div className="space-y-1.5">
                                      <p className="text-xs font-bold text-[#202124]">
                                        Field-Level Differences (Current vs. Imported)
                                      </p>
                                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        {row.diffs.map((d) => (
                                          <div
                                            key={d.field}
                                            className="rounded-[10px] border border-[#E9E9EC] bg-white p-2.5 text-xs"
                                          >
                                            <p className="font-semibold text-[#202124]">{d.field}</p>
                                            <p className="text-[#6B7280] mt-0.5">
                                              Current: <span className="font-mono">{d.currentValue}</span>
                                            </p>
                                            <p className="text-[#166534] font-medium mt-0.5">
                                              Imported: <span className="font-mono">{d.importedValue}</span>
                                            </p>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}

                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    <div>
                                      <p className="text-xs font-semibold text-[#6B7280] mb-1">
                                        Original Uploaded Values
                                      </p>
                                      <pre className="rounded-[10px] border border-[#E9E9EC] bg-white p-2.5 text-[11px] font-mono overflow-x-auto">
                                        {JSON.stringify(row.rawRow, null, 2)}
                                      </pre>
                                    </div>
                                    <div>
                                      <p className="text-xs font-semibold text-[#6B7280] mb-1">
                                        Normalized Application Record
                                      </p>
                                      <pre className="rounded-[10px] border border-[#E9E9EC] bg-white p-2.5 text-[11px] font-mono overflow-x-auto">
                                        {JSON.stringify(row.normalizedRecord ?? row.mappedRow, null, 2)}
                                      </pre>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Preview Pagination */}
              {totalPreviewPages > 1 && (
                <div className="flex items-center justify-between text-xs text-[#6B7280]">
                  <span className="tabular-nums">
                    Showing page {previewPage} of {totalPreviewPages} ({filteredPreviewRows.length} matching rows)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={previewPage <= 1}
                      onClick={() => setPreviewPage((p) => Math.max(1, p - 1))}
                      className="rounded-[8px] border border-[#E9E9EC] bg-white px-3 py-1.5 font-semibold text-[#202124] disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={previewPage >= totalPreviewPages}
                      onClick={() => setPreviewPage((p) => Math.min(totalPreviewPages, p + 1))}
                      className="rounded-[8px] border border-[#E9E9EC] bg-white px-3 py-1.5 font-semibold text-[#202124] disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Step 9: Real-Time Import Progress Interface */}
          {isImporting && importProgress && (
            <section
              aria-live="polite"
              className="rounded-[18px] border border-[#D92332] bg-white p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#202124]">
                    Importing {ENTITY_LABELS[importType]}
                  </h3>
                  <p className="text-xs text-[#6B7280] tabular-nums">
                    Batch {importProgress.currentBatch} of {importProgress.totalBatches} ·{' '}
                    {importProgress.processed} / {importProgress.total} records processed
                  </p>
                </div>
                <span className="text-lg font-bold text-[#D92332] tabular-nums">
                  {importProgress.percent}% complete
                </span>
              </div>

              <div className="w-full h-3 rounded-full bg-[#FAFAFA] border border-[#E9E9EC] overflow-hidden">
                <div
                  className="h-full bg-[#D92332] transition-transform duration-150 origin-left"
                  style={{transform: `scaleX(${importProgress.percent / 100})`}}
                />
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
                <span className="text-[#166534] font-semibold">
                  Created: {importProgress.created}
                </span>
                <span className="text-[#D97706] font-semibold">
                  Updated: {importProgress.updated}
                </span>
                <span className="text-[#6B7280] font-semibold">
                  Skipped: {importProgress.skipped}
                </span>
                <span className="text-[#B91F2C] font-semibold">
                  Failed: {importProgress.failed}
                </span>
              </div>
            </section>
          )}

          {/* Step 10: Detailed Import Completion Report */}
          {completionReport && (
            <section
              aria-label="Import completion report"
              className="rounded-[18px] border border-[#E9E9EC] bg-white p-5 sm:p-6 space-y-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <CheckCircle2
                      className={`w-5 h-5 ${
                        completionReport.status === 'completed'
                          ? 'text-[#166534]'
                          : completionReport.status === 'completed_with_errors'
                            ? 'text-[#D97706]'
                            : 'text-[#B91F2C]'
                      }`}
                      aria-hidden="true"
                    />
                    <h3 className="text-base sm:text-lg font-bold text-[#202124]">
                      Import Completion Report —{' '}
                      {completionReport.status === 'completed'
                        ? 'Completed Successfully'
                        : completionReport.status === 'completed_with_errors'
                          ? 'Completed with Partial Errors'
                          : 'Import Failed'}
                    </h3>
                  </div>
                  <p className="text-xs text-[#6B7280] tabular-nums">
                    Dataset: {ENTITY_LABELS[completionReport.importType]} · File: {completionReport.fileName} · Started:{' '}
                    {formatIstTimestamp(completionReport.startedAt)} · Finished:{' '}
                    {formatIstTimestamp(completionReport.completedAt)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      triggerDownload(
                        `KMT_Saarthi_Import_Summary_${completionReport.importType}.json`,
                        JSON.stringify(completionReport, null, 2),
                        'application/json;charset=utf-8'
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#E9E9EC] bg-[#FAFAFA] px-3 py-2 text-xs font-semibold text-[#202124] hover:border-[#D92332] transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    Download Import Summary (JSON)
                  </button>

                  {completionReport.issues.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        triggerDownload(
                          `KMT_Saarthi_Error_Report_${completionReport.importType}.csv`,
                          generateErrorReportCsv(completionReport.issues),
                          'text/csv;charset=utf-8'
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#F5C2C7] bg-[#FFF0F1] px-3 py-2 text-xs font-semibold text-[#B91F2C] hover:bg-[#D92332] hover:text-white transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      Download Error Report (CSV)
                    </button>
                  )}

                  {completionReport.failedRecords.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        void executeBatchImport(
                          completionReport.failedRecords.map((f) => f.record)
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#D92332] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#B91F2C] transition-colors"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      Retry {completionReport.failedRecords.length} Failed Record(s)
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-xs tabular-nums">
                <div className="rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] p-3">
                  <p className="text-[#6B7280]">Total Processed</p>
                  <p className="text-lg font-bold text-[#202124] mt-0.5">
                    {completionReport.totalProcessed}
                  </p>
                </div>
                <div className="rounded-[12px] border border-[#B7E1CD] bg-[#E9F7EF]/50 p-3">
                  <p className="text-[#166534]">Created</p>
                  <p className="text-lg font-bold text-[#166534] mt-0.5">
                    {completionReport.createdCount}
                  </p>
                </div>
                <div className="rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] p-3">
                  <p className="text-[#6B7280]">Updated</p>
                  <p className="text-lg font-bold text-[#202124] mt-0.5">
                    {completionReport.updatedCount}
                  </p>
                </div>
                <div className="rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] p-3">
                  <p className="text-[#6B7280]">Skipped</p>
                  <p className="text-lg font-bold text-[#6B7280] mt-0.5">
                    {completionReport.skippedCount}
                  </p>
                </div>
                <div className="rounded-[12px] border border-[#F5C2C7] bg-[#FFF0F1]/60 p-3">
                  <p className="text-[#B91F2C]">Failed</p>
                  <p className="text-lg font-bold text-[#B91F2C] mt-0.5">
                    {completionReport.failedCount}
                  </p>
                </div>
                <div className="rounded-[12px] border border-[#F6D79A] bg-[#FEF6E6]/60 p-3">
                  <p className="text-[#9C650C]">Warnings</p>
                  <p className="text-lg font-bold text-[#9C650C] mt-0.5">
                    {completionReport.warningCount}
                  </p>
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      {/* =====================================================================
          TAB 2: PROFESSIONAL EXPORT WORKFLOW
         ===================================================================== */}
      {activeTab === 'export' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-7 rounded-[18px] border border-[#E9E9EC] bg-white p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#202124]">
                  1. Select Datasets &amp; Output Format
                </h3>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Extract live records from the KMT Saarthi database. Exports preserve Marathi and Hindi Unicode and never include credentials or secrets.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSelectAllExportDatasets}
                className="text-xs font-semibold text-[#D92332] hover:underline"
              >
                Select All Datasets
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  {id: 'stops', label: 'Bus Stops', count: stops.length, desc: 'Coordinates, Marathi/Hindi names, aliases'},
                  {id: 'routes', label: 'Routes', count: routes.length, desc: 'Ordered stop chains, service days, status'},
                  {id: 'buses', label: 'Buses', count: buses.length, desc: 'Fleet numbers, route assignments, capacity'},
                  {id: 'schedules', label: 'Timetables (IST)', count: schedules.length, desc: '24-hour local IST stop departure times'},
                  {id: 'alerts', label: 'Service Alerts', count: alerts.length, desc: 'Multilingual passenger advisories'},
                ] as {id: ImportEntityType; label: string; count: number; desc: string}[]
              ).map((ds) => {
                const checked = selectedExportDatasets.has(ds.id);
                return (
                  <label
                    key={ds.id}
                    className={`flex items-start gap-3 rounded-[14px] border p-3.5 cursor-pointer transition-colors ${
                      checked
                        ? 'border-[#D92332] bg-[#FFF0F1]/40'
                        : 'border-[#E9E9EC] bg-[#FAFAFA] hover:bg-white'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleExportDataset(ds.id)}
                      className="mt-0.5 rounded border-[#E9E9EC] text-[#D92332] focus:ring-[#D92332]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-bold text-[#202124]">{ds.label}</span>
                        <span className="text-xs font-mono tabular-nums text-[#6B7280]">
                          {ds.count} records
                        </span>
                      </div>
                      <p className="text-xs text-[#6B7280] mt-0.5">{ds.desc}</p>
                    </div>
                  </label>
                );
              })}
            </div>

            {/* Format & Optional Filters */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#E9E9EC]">
              <div>
                <label htmlFor="exp-format" className="block text-xs font-semibold text-[#202124] mb-1.5">
                  Export File Format
                </label>
                <select
                  id="exp-format"
                  value={exportFormat}
                  onChange={(e) => setExportFormat(e.target.value as 'csv' | 'json')}
                  className="w-full rounded-[12px] border border-[#E9E9EC] bg-white px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[#202124] focus:border-[#D92332] focus:outline-none min-h-[42px]"
                >
                  <option value="csv">CSV (UTF-8 with Excel BOM &amp; Formula Protection)</option>
                  <option value="json">JSON (Structured Unicode Records)</option>
                </select>
              </div>

              <div>
                <label htmlFor="exp-ver-filter" className="block text-xs font-semibold text-[#202124] mb-1.5">
                  Filter by Verification Status
                </label>
                <select
                  id="exp-ver-filter"
                  value={exportVerificationFilter}
                  onChange={(e) =>
                    setExportVerificationFilter(e.target.value as VerificationStatus | 'all')
                  }
                  className="w-full rounded-[12px] border border-[#E9E9EC] bg-white px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[#202124] focus:border-[#D92332] focus:outline-none min-h-[42px]"
                >
                  <option value="all">All Verification Statuses</option>
                  <option value="verified">Verified Only</option>
                  <option value="unverified">Unverified Only</option>
                  <option value="demo">Demo / Sample Only</option>
                </select>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="exp-search" className="block text-xs font-semibold text-[#202124] mb-1.5">
                  Optional Keyword Filter
                </label>
                <div className="relative">
                  <Filter className="w-3.5 h-3.5 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    id="exp-search"
                    type="search"
                    value={exportSearchQuery}
                    onChange={(e) => setExportSearchQuery(e.target.value)}
                    placeholder="Filter exported records by stop name, route code, or ID..."
                    className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white pl-9 pr-3.5 py-2 text-xs sm:text-sm text-[#202124] focus:border-[#D92332] focus:outline-none min-h-[40px]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#202124] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={exportActiveOnly}
                    onChange={(e) => setExportActiveOnly(e.target.checked)}
                    className="rounded border-[#E9E9EC] text-[#D92332] focus:ring-[#D92332]"
                  />
                  <span>Export active records only</span>
                </label>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#202124] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={exportIncludeMetadata}
                    onChange={(e) => setExportIncludeMetadata(e.target.checked)}
                    className="rounded border-[#E9E9EC] text-[#D92332] focus:ring-[#D92332]"
                  />
                  <span>Include provenance metadata</span>
                </label>

                {exportFormat === 'json' && (
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-[#202124] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={exportPrettyJson}
                      onChange={(e) => setExportPrettyJson(e.target.checked)}
                      className="rounded border-[#E9E9EC] text-[#D92332] focus:ring-[#D92332]"
                    />
                    <span>Human-readable pretty JSON</span>
                  </label>
                )}
              </div>
            </div>
          </section>

          {/* Export Preview & Action Card */}
          <section className="lg:col-span-5 rounded-[18px] border border-[#E9E9EC] bg-white p-5 sm:p-6 space-y-5">
            <div>
              <h3 className="text-base font-bold text-[#202124]">2. Export Summary &amp; Preview</h3>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Review the exact datasets, record counts, and filename before downloading.
              </p>
            </div>

            <dl className="space-y-3 text-xs border-y border-[#E9E9EC] py-4">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#6B7280]">Target Filename</dt>
                <dd className="font-mono font-semibold text-[#202124] truncate">
                  {exportPreviewStats.targetFileName}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#6B7280]">Output Format</dt>
                <dd className="font-semibold uppercase text-[#202124]">{exportFormat}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#6B7280]">Total Matching Records</dt>
                <dd className="font-mono font-bold text-sm text-[#202124] tabular-nums">
                  {exportPreviewStats.totalRecords}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#6B7280]">Estimated File Size</dt>
                <dd className="font-mono tabular-nums text-[#202124]">
                  ~{Math.max(1, Math.round(exportPreviewStats.estimatedBytes / 1024))} KB
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#6B7280]">Applied Filters</dt>
                <dd className="text-[#202124]">
                  {exportActiveOnly ? 'Active only' : 'All statuses'} ·{' '}
                  {exportVerificationFilter === 'all' ? 'All tags' : exportVerificationFilter}
                </dd>
              </div>
            </dl>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#6B7280]">Included Dataset Breakdown</p>
              <div className="space-y-1.5">
                {exportPreviewStats.selectedList.map((ds) => (
                  <div
                    key={ds}
                    className="flex items-center justify-between rounded-[10px] bg-[#FAFAFA] border border-[#E9E9EC] px-3 py-2 text-xs"
                  >
                    <span className="font-semibold text-[#202124]">{ENTITY_LABELS[ds]}</span>
                    <span className="font-mono tabular-nums text-[#6B7280]">
                      {exportPreviewStats.countsByDataset[ds] ?? 0} record(s)
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={isExporting || exportPreviewStats.selectedList.length === 0}
              onClick={() => void handleExecuteExport()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-[14px] bg-[#D92332] disabled:bg-[#E9E9EC] px-5 py-3 text-xs sm:text-sm font-bold text-white hover:bg-[#B91F2C] transition-colors min-h-[46px]"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>
                {isExporting
                  ? 'Generating Export…'
                  : `Generate & Download ${exportFormat.toUpperCase()} (${exportPreviewStats.totalRecords} Records)`}
              </span>
            </button>
          </section>
        </div>
      )}

      {/* =====================================================================
          TAB 3: FULL APPLICATION BACKUP & RESTORE
         ===================================================================== */}
      {activeTab === 'backup' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Full Backup Creation Card */}
          <section className="lg:col-span-5 rounded-[18px] border border-[#E9E9EC] bg-white p-5 sm:p-6 space-y-5">
            <div className="space-y-1">
              <h3 className="text-base font-bold text-[#202124]">
                Full Application Backup
              </h3>
              <p className="text-xs text-[#6B7280]">
                Generate a versioned, checksum-verified JSON snapshot of all 5 KMT Saarthi transport collections (`stops`, `routes`, `buses`, `schedules`, `alerts`).
              </p>
            </div>

            <div className="rounded-[14px] border border-[#E9E9EC] bg-[#FAFAFA] p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#6B7280]">Application Schema Version</span>
                <span className="font-mono font-semibold text-[#202124]">v1.0 (Format 1)</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#6B7280]">Total Records Included</span>
                <span className="font-mono font-bold text-[#202124] tabular-nums">
                  {stops.length + routes.length + buses.length + schedules.length + alerts.length}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#6B7280]">Server Pre-Replace Recovery Copy</span>
                <span className="font-semibold text-[#166534]">
                  {hasRecoverySnapshot
                    ? `Available (${formatIstTimestamp(lastRecoverySnapshotAt!)})`
                    : 'Created automatically before replace'}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={isGeneratingBackup}
              onClick={() => void handleGenerateFullBackup()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-[14px] bg-[#D92332] px-5 py-3 text-xs sm:text-sm font-bold text-white hover:bg-[#B91F2C] transition-colors min-h-[46px]"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>
                {isGeneratingBackup
                  ? 'Creating Full Backup…'
                  : 'Create & Download Full Backup (.json)'}
              </span>
            </button>
          </section>

          {/* Verified Backup Restore Card */}
          <section className="lg:col-span-7 rounded-[18px] border border-[#E9E9EC] bg-white p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#202124]">
                  Verify &amp; Restore Application Backup
                </h3>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Validates application ID, schema version, integrity checksum, and relational references before restoring.
                </p>
              </div>
              <button
                type="button"
                onClick={handleLoadCurrentAsRestorePreview}
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#E9E9EC] bg-[#FAFAFA] px-3 py-2 text-xs font-semibold text-[#202124] hover:border-[#D92332] transition-colors"
              >
                Load Current Snapshot for Restore Preview
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] px-4 py-2.5 text-xs font-semibold text-[#202124] hover:border-[#D92332] cursor-pointer transition-colors min-h-[42px]">
                <Upload className="w-4 h-4 text-[#D92332]" aria-hidden="true" />
                <span>Upload Backup File (.json)</span>
                <input
                  ref={restoreFileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => void handleRestoreFileChange(e)}
                  className="sr-only"
                />
              </label>
              {restoreFileName && (
                <span className="text-xs font-mono text-[#6B7280]">{restoreFileName}</span>
              )}
            </div>

            {/* Restore Mode & Selective Datasets */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="restore-mode" className="block text-xs font-semibold text-[#202124] mb-1.5">
                  Restore Strategy
                </label>
                <select
                  id="restore-mode"
                  value={restoreStrategy}
                  onChange={(e) => setRestoreStrategy(e.target.value as ImportStrategy)}
                  className="w-full rounded-[12px] border border-[#E9E9EC] bg-white px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[#202124] focus:border-[#D92332] focus:outline-none min-h-[42px]"
                >
                  <option value="upsert">Merge &amp; Update Matching Records (Safe Default)</option>
                  <option value="add_only">Restore Missing Records Only (No Overwrites)</option>
                  <option value="update_only">Update Existing Records Only</option>
                  <option value="replace">Replace Selected Datasets Completely</option>
                </select>
              </div>

              <div>
                <p className="block text-xs font-semibold text-[#202124] mb-1.5">
                  Datasets to Restore
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {(['stops', 'routes', 'buses', 'schedules', 'alerts'] as ImportEntityType[]).map(
                    (ds) => {
                      const active = restoreSelectedDatasets.has(ds);
                      return (
                        <button
                          key={ds}
                          type="button"
                          onClick={() => toggleRestoreDataset(ds)}
                          className={`rounded-[10px] px-2.5 py-1.5 text-xs font-semibold border transition-colors capitalize ${
                            active
                              ? 'border-[#D92332] bg-[#FFF0F1] text-[#D92332]'
                              : 'border-[#E9E9EC] bg-[#FAFAFA] text-[#6B7280]'
                          }`}
                        >
                          {ds}
                        </button>
                      );
                    }
                  )}
                </div>
              </div>
            </div>

            {/* Pre-Restore Validation Report */}
            {restoreValidation && (
              <div className="rounded-[14px] border border-[#E9E9EC] bg-[#FAFAFA] p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#202124] flex items-center gap-1.5">
                    {restoreValidation.valid ? (
                      <ShieldCheck className="w-4 h-4 text-[#166534]" aria-hidden="true" />
                    ) : (
                      <ShieldAlert className="w-4 h-4 text-[#B91F2C]" aria-hidden="true" />
                    )}
                    {restoreValidation.valid
                      ? 'Backup Structure & Schema Verified'
                      : 'Backup Validation Failed'}
                  </span>
                  {restoreValidation.metadata && (
                    <span className="font-mono text-[#6B7280]">
                      Schema v{restoreValidation.metadata.schemaVersion} ·{' '}
                      {restoreValidation.metadata.checksum}
                    </span>
                  )}
                </div>

                {restoreValidation.errors.length > 0 && (
                  <ul className="list-disc pl-5 space-y-1 text-[#B91F2C] font-medium">
                    {restoreValidation.errors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                )}

                {restoreValidation.warnings.length > 0 && (
                  <ul className="list-disc pl-5 space-y-1 text-[#9C650C]">
                    {restoreValidation.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                )}

                {restoreValidation.datasetPreviews && (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
                    {(['stops', 'routes', 'buses', 'schedules', 'alerts'] as ImportEntityType[]).map(
                      (col) => {
                        const p = restoreValidation.datasetPreviews![col];
                        const isSelected = restoreSelectedDatasets.has(col);
                        return (
                          <div
                            key={col}
                            className={`rounded-[10px] border p-2.5 tabular-nums ${
                              isSelected
                                ? 'border-[#E9E9EC] bg-white'
                                : 'border-[#E9E9EC] bg-[#FAFAFA] opacity-50'
                            }`}
                          >
                            <p className="font-bold capitalize text-[#202124]">{col}</p>
                            <p className="text-[#166534] mt-0.5">+{p.summary.toCreate} new</p>
                            <p className="text-[#D97706]">{p.summary.toUpdate} update</p>
                          </div>
                        );
                      }
                    )}
                  </div>
                )}

                {restoreValidation.valid && (
                  <div className="pt-2">
                    <button
                      type="button"
                      disabled={isRestoring}
                      onClick={() => setRestoreConfirmOpen(true)}
                      className="inline-flex items-center gap-2 rounded-[12px] bg-[#D92332] px-5 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-[#B91F2C] transition-colors min-h-[42px]"
                    >
                      <RotateCcw className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {isRestoring ? 'Restoring Backup…' : 'Confirm & Restore Selected Datasets'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* =====================================================================
          TAB 4: ADMINISTRATIVE OPERATION HISTORY
         ===================================================================== */}
      {activeTab === 'history' && (
        <section className="rounded-[18px] border border-[#E9E9EC] bg-white p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#202124]">
                Administrative Data Operation History
              </h3>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Audit log of real import, export, backup, and restore operations executed by authorized administrators.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <input
                type="search"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search history by file, admin, or ID..."
                aria-label="Search operation history"
                className="w-full sm:w-64 rounded-[10px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-1.5 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none min-h-[36px]"
              />
              <div className="flex items-center gap-1 bg-[#FAFAFA] p-1 rounded-[10px] border border-[#E9E9EC]">
                {(['all', 'import', 'export', 'backup', 'restore'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setHistoryTypeFilter(t)}
                    className={`rounded-[8px] px-2.5 py-1 text-xs font-semibold capitalize transition-colors ${
                      historyTypeFilter === t
                        ? 'bg-white text-[#202124] shadow-2xs border border-[#E9E9EC]'
                        : 'text-[#6B7280] hover:text-[#202124]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {combinedHistory.length === 0 ? (
            <div className="rounded-[14px] border border-[#E9E9EC] bg-[#FAFAFA] p-8 text-center space-y-2">
              <p className="text-sm font-bold text-[#202124]">No matching data operations recorded</p>
              <p className="text-xs text-[#6B7280]">
                Run an import, export, or backup operation to view real execution logs here.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-[14px] border border-[#E9E9EC]">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#E9E9EC] bg-[#FAFAFA] text-[#6B7280]">
                    <th className="py-2.5 px-3.5 font-semibold">Operation ID &amp; Time (IST)</th>
                    <th className="py-2.5 px-3.5 font-semibold">Type &amp; Format</th>
                    <th className="py-2.5 px-3.5 font-semibold">Datasets &amp; File</th>
                    <th className="py-2.5 px-3.5 font-semibold">Status</th>
                    <th className="py-2.5 px-3.5 font-semibold">Record Counts</th>
                    <th className="py-2.5 px-3.5 font-semibold">Administrator</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E9EC]">
                  {combinedHistory.map((op) => (
                    <tr key={op.id} className="hover:bg-[#FAFAFA]">
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <p className="font-mono font-semibold text-[#202124]">{op.id}</p>
                        <p className="text-[#6B7280] tabular-nums">{formatIstTimestamp(op.completedAt)}</p>
                      </td>
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <span className="font-bold uppercase text-[#202124]">{op.operationType}</span>
                        <span className="text-[#6B7280]"> · {op.fileFormat.toUpperCase()}</span>
                        {op.strategy && (
                          <p className="text-[11px] text-[#6B7280]">Mode: {op.strategy}</p>
                        )}
                      </td>
                      <td className="py-3 px-3.5">
                        <p className="font-semibold text-[#202124] capitalize">
                          {op.datasets.join(', ')}
                        </p>
                        <p className="font-mono text-[#6B7280] truncate max-w-xs">{op.fileName}</p>
                      </td>
                      <td className="py-3 px-3.5 whitespace-nowrap font-semibold">
                        <span
                          className={
                            op.status === 'completed'
                              ? 'text-[#166534]'
                              : op.status === 'completed_with_errors'
                                ? 'text-[#D97706]'
                                : 'text-[#B91F2C]'
                          }
                        >
                          {op.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-3.5 tabular-nums text-[#202124]">
                        {op.operationType === 'import' || op.operationType === 'restore' ? (
                          <span>
                            {op.createdCount} created · {op.updatedCount} updated · {op.skippedCount} skipped ·{' '}
                            {op.failedCount} failed
                          </span>
                        ) : (
                          <span>{op.processedCount} processed</span>
                        )}
                      </td>
                      <td className="py-3 px-3.5 text-[#6B7280] whitespace-nowrap">
                        {op.adminEmail}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* =====================================================================
          IMPORT CONFIRMATION DIALOG (With Explicit Destructive Safeguard)
         ===================================================================== */}
      {confirmImportOpen && preview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-import-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#202124]/50 p-4"
        >
          <div className="max-w-lg w-full rounded-[20px] border border-[#E9E9EC] bg-white p-6 space-y-4 shadow-lg">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FFF0F1] text-[#D92332] flex items-center justify-center shrink-0">
                {strategy === 'replace' ? (
                  <ShieldAlert className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                )}
              </div>
              <div>
                <h3 id="confirm-import-title" className="text-base font-bold text-[#202124]">
                  {strategy === 'replace'
                    ? `Confirm Destructive Replacement of ${ENTITY_LABELS[importType]}`
                    : `Confirm ${ENTITY_LABELS[importType]} Import`}
                </h3>
                <p className="text-xs text-[#6B7280] mt-1">
                  File: <span className="font-mono text-[#202124]">{preview.fileName}</span> · Strategy:{' '}
                  <strong className="text-[#202124]">{strategy}</strong>
                </p>
              </div>
            </div>

            <div className="rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] p-3.5 text-xs space-y-1.5 tabular-nums">
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Records to create:</span>
                <strong className="text-[#166534]">+{preview.summary.toCreate}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Records to update:</span>
                <strong className="text-[#D97706]">{preview.summary.toUpdate}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Records to skip:</span>
                <strong className="text-[#6B7280]">{preview.summary.skipped}</strong>
              </div>
              {strategy === 'replace' && (
                <div className="flex justify-between text-[#B91F2C] pt-1 border-t border-[#E9E9EC]">
                  <span>Existing records to be deleted:</span>
                  <strong>{preview.summary.toDeleteInReplace}</strong>
                </div>
              )}
            </div>

            {strategy === 'replace' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="confirm-replace-input"
                  className="block text-xs font-bold text-[#B91F2C]"
                >
                  Type REPLACE to confirm replacing the {ENTITY_LABELS[importType]} dataset:
                </label>
                <input
                  id="confirm-replace-input"
                  type="text"
                  value={replaceConfirmPhrase}
                  onChange={(e) => setReplaceConfirmPhrase(e.target.value)}
                  placeholder="REPLACE"
                  className="w-full rounded-[10px] border border-[#F5C2C7] bg-white px-3 py-2 text-xs font-mono text-[#202124] focus:border-[#D92332] focus:outline-none"
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmImportOpen(false);
                  setReplaceConfirmPhrase('');
                }}
                className="rounded-[12px] border border-[#E9E9EC] bg-white px-4 py-2 text-xs font-semibold text-[#202124] hover:bg-[#FAFAFA] min-h-[40px]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={strategy === 'replace' && replaceConfirmPhrase.trim() !== 'REPLACE'}
                onClick={() => void executeBatchImport(preview.validRecords)}
                className="inline-flex items-center gap-1.5 rounded-[12px] bg-[#D92332] disabled:bg-[#E9E9EC] disabled:text-[#6B7280] px-4 py-2 text-xs font-bold text-white hover:bg-[#B91F2C] transition-colors min-h-[40px]"
              >
                <span>Execute Import Now</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          RESTORE CONFIRMATION DIALOG
         ===================================================================== */}
      {restoreConfirmOpen && restoreValidation && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-restore-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#202124]/50 p-4"
        >
          <div className="max-w-lg w-full rounded-[20px] border border-[#E9E9EC] bg-white p-6 space-y-4 shadow-lg">
            <h3 id="confirm-restore-title" className="text-base font-bold text-[#202124]">
              Confirm Backup Restoration
            </h3>
            <p className="text-xs text-[#6B7280]">
              Restoring datasets:{' '}
              <strong className="text-[#202124] capitalize">
                {Array.from(restoreSelectedDatasets).join(', ')}
              </strong>{' '}
              using strategy <strong className="text-[#202124]">{restoreStrategy}</strong>. An automatic pre-restore recovery snapshot will be saved on the server.
            </p>

            {restoreStrategy === 'replace' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="confirm-restore-input"
                  className="block text-xs font-bold text-[#B91F2C]"
                >
                  Type RESTORE to confirm replacing selected datasets:
                </label>
                <input
                  id="confirm-restore-input"
                  type="text"
                  value={restoreConfirmPhrase}
                  onChange={(e) => setRestoreConfirmPhrase(e.target.value)}
                  placeholder="RESTORE"
                  className="w-full rounded-[10px] border border-[#F5C2C7] bg-white px-3 py-2 text-xs font-mono text-[#202124] focus:border-[#D92332] focus:outline-none"
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setRestoreConfirmOpen(false);
                  setRestoreConfirmPhrase('');
                }}
                className="rounded-[12px] border border-[#E9E9EC] bg-white px-4 py-2 text-xs font-semibold text-[#202124] hover:bg-[#FAFAFA] min-h-[40px]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  restoreStrategy === 'replace' && restoreConfirmPhrase.trim() !== 'RESTORE'
                }
                onClick={() => void handleExecuteRestore()}
                className="inline-flex items-center gap-1.5 rounded-[12px] bg-[#D92332] disabled:bg-[#E9E9EC] disabled:text-[#6B7280] px-4 py-2 text-xs font-bold text-white hover:bg-[#B91F2C] transition-colors min-h-[40px]"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Restore Backup Now</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
