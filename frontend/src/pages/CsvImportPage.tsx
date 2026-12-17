import { useMemo, useState, type ChangeEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import Papa from "papaparse";
import { Upload, AlertCircle, CheckCircle2, FileText } from "lucide-react";
import { COLORS } from "../theme/tokens";
import { api, ApiClientError } from "../services/api";
import { SHARMA_WEDDING_CSV_TEMPLATE } from "../data/demoLoader";
import { formatApiError, useWorkspace } from "../hooks/useEventWorkspace";
import { EmptyState } from "../components/common/EmptyState";
import type { CsvImportError } from "../types/seating";

export function CsvImportPage() {
  const navigate = useNavigate();
  const { activeEvent, refreshWorkspace, pushToast } = useWorkspace();
  const [csvText, setCsvText] = useState("");
  const [importing, setImporting] = useState(false);
  const [importErrors, setImportErrors] = useState<CsvImportError[]>([]);
  const [generalError, setGeneralError] = useState<string | null>(null);

  const parsedPreview = useMemo(() => {
    if (!csvText.trim()) return { rows: [] as Record<string, string>[], fields: [] as string[] };
    const result = Papa.parse<Record<string, string>>(csvText.trim(), {
      header: true,
      skipEmptyLines: true,
    });
    return {
      rows: result.data.slice(0, 10),
      fields: result.meta.fields ?? [],
    };
  }, [csvText]);

  if (!activeEvent) {
    return (
      <EmptyState
        icon={<Upload className="w-6 h-6" />}
        title="No Active Event"
        description="Select or create an event before importing guest CSV files."
        action={
          <Link
            to="/events"
            className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
            style={{ backgroundColor: COLORS.glacierBlue }}
          >
            Go to Events
          </Link>
        }
      />
    );
  }

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(typeof reader.result === "string" ? reader.result : "");
      setImportErrors([]);
      setGeneralError(null);
    };
    reader.readAsText(file);
  };

  const handleImport = async () => {
    if (!csvText.trim()) {
      setGeneralError("Please upload or paste CSV data first.");
      return;
    }
    setImporting(true);
    setImportErrors([]);
    setGeneralError(null);
    try {
      const result = await api.importGuestsCsv(activeEvent.event_id, csvText);
      await refreshWorkspace(activeEvent.event_id);
      pushToast("success", `Imported ${result.imported_count} guest(s) successfully.`);
      navigate("/guests");
    } catch (err) {
      setGeneralError(formatApiError(err));
      if (err instanceof ApiClientError && Array.isArray(err.details)) {
        setImportErrors(err.details as CsvImportError[]);
      }
    } finally {
      setImporting(false);
    }
  };

  const sampleSnippet = [
    "guest_id,name,group_id,relationship,is_elderly,wheelchair_accessible,vip_status,dietary_notes,attendance_status",
    "G201,Ananya Sharma,FAM-SHARMA,Bride Family,false,false,true,Vegetarian,confirmed",
    "G202,Suresh Kapoor,FAM-KAPOOR,Groom Family,true,true,false,,confirmed",
  ].join("\n");

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">CSV Guest Import</h1>
          <p className="text-sm text-slate-600">
            Preview CSV rows with PapaParse and validate strictly on the backend before saving.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setCsvText(sampleSnippet);
              setImportErrors([]);
              setGeneralError(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border bg-white hover:bg-slate-50"
            style={{ borderColor: COLORS.silver }}
          >
            <FileText className="w-3.5 h-3.5" /> Load 2-Row Sample
          </button>
          <button
            type="button"
            onClick={() => {
              setCsvText(SHARMA_WEDDING_CSV_TEMPLATE);
              setImportErrors([]);
              setGeneralError(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border bg-white hover:bg-slate-50"
            style={{ borderColor: COLORS.silver }}
          >
            Load 120-Guest Sharma CSV
          </button>
        </div>
      </div>

      <div
        className="rounded-xl border p-5 shadow-sm space-y-4"
        style={{ backgroundColor: COLORS.snowWhite, borderColor: COLORS.silver }}
      >
        <div>
          <label htmlFor="csv-file-input" className="block text-xs font-semibold mb-1.5">
            Upload .csv File
          </label>
          <input
            id="csv-file-input"
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            className="block text-sm text-slate-600"
          />
        </div>

        <div>
          <label htmlFor="csv-textarea" className="block text-xs font-semibold mb-1.5">
            Or Paste CSV Content (Required column: <code>name</code>)
          </label>
          <textarea
            id="csv-textarea"
            rows={7}
            value={csvText}
            onChange={(e) => {
              setCsvText(e.target.value);
              setImportErrors([]);
              setGeneralError(null);
            }}
            placeholder={sampleSnippet}
            className="w-full rounded-lg border p-3 font-mono text-xs bg-white"
            style={{ borderColor: COLORS.silver }}
          />
        </div>

        <button
          type="button"
          disabled={importing}
          onClick={() => void handleImport()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-60"
          style={{ backgroundColor: COLORS.glacierBlue }}
        >
          <Upload className="w-4 h-4" />
          {importing ? "Validating & Importing..." : "Validate & Import Guests"}
        </button>
      </div>

      {generalError && (
        <div
          role="alert"
          className="rounded-xl border p-4 bg-rose-50 border-rose-200 text-rose-900 space-y-2"
        >
          <div className="flex items-center gap-2 font-semibold text-sm">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{generalError}</span>
          </div>
          {importErrors.length > 0 && (
            <ul className="list-disc pl-6 text-xs space-y-1">
              {importErrors.map((err, idx) => (
                <li key={`${err.row_number}-${idx}`}>
                  Row {err.row_number}
                  {err.guest_id ? ` (${err.guest_id})` : ""}
                  {err.field ? ` [${err.field}]` : ""}: {err.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {parsedPreview.rows.length > 0 && (
        <div
          className="rounded-xl border p-5 shadow-sm space-y-3"
          style={{ backgroundColor: COLORS.snowWhite, borderColor: COLORS.silver }}
        >
          <div className="flex items-center gap-2 text-sm font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
            <span>Client Preview (first {parsedPreview.rows.length} rows)</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b bg-slate-100 text-slate-600">
                <tr>
                  {parsedPreview.fields.map((col) => (
                    <th key={col} className="px-3 py-2">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {parsedPreview.rows.map((row, idx) => (
                  <tr key={idx}>
                    {parsedPreview.fields.map((col) => (
                      <td key={col} className="px-3 py-1.5">
                        {row[col] || "—"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
