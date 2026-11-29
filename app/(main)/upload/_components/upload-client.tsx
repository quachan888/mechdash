'use client';

import { useState, useCallback, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Upload, FileText, CheckCircle, XCircle, AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

type MapInfo = {
  header: string[];
  map: Record<string, number>;
  missing: string[];
  fields: { key: string; label: string; required: boolean }[];
};

export default function UploadClient() {
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [overrideDuplicates, setOverrideDuplicates] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [mapInfo, setMapInfo] = useState<MapInfo | null>(null);
  const [mapping, setMapping] = useState<Record<string, number>>({});
  const pending = useRef<{ text: string; name: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const send = useCallback(async (text: string, name: string, map?: Record<string, number>) => {
    setUploading(true);
    setResult(null);
    try {
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csvText: text, fileName: name, overrideDuplicates, mapping: map }),
      });
      const data = await res?.json?.();
      if (res.status === 422 && data?.needsMapping) {
        pending.current = { text, name };
        setMapInfo(data);
        setMapping(data.map ?? {});
        toast.error(data.error);
        return;
      }
      if (res?.ok) {
        setMapInfo(null);
        setResult(data);
        const action = overrideDuplicates ? 'replaced and reimported' : 'added';
        toast.success(`Upload complete! ${data?.newRecords ?? 0} repair orders ${action}.`);
      } else {
        toast.error(data?.error ?? 'Upload failed');
      }
    } catch (err: any) {
      toast.error('Upload failed: ' + (err?.message ?? 'Unknown error'));
    } finally {
      setUploading(false);
    }
  }, [overrideDuplicates]);

  const handleFile = useCallback(async (file: File | null | undefined) => {
    if (!file) return;
    if (!file?.name?.toLowerCase?.().endsWith('.csv')) {
      toast.error('Please upload a CSV file');
      return;
    }
    setMapInfo(null);
    await send(await file.text(), file?.name ?? 'upload.csv');
  }, [send]);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e?.dataTransfer?.files?.[0];
    handleFile(file);
  }, [handleFile]);

  return (
    <div className="p-6 space-y-6 max-w-3xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-[#1e3a5f]">Upload CSV</h1>
        <p className="text-muted-foreground text-sm">Import technician hours from your CSV export</p>
      </div>

      <Card className="shadow-md">
        <CardContent className="p-8">
          <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border bg-muted/30 px-3 py-2 text-sm">
            <label htmlFor="override-duplicates" className="flex cursor-pointer items-center gap-3">
              <input
                id="override-duplicates"
                type="checkbox"
                checked={overrideDuplicates}
                onChange={(e) => setOverrideDuplicates(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-amber-500 focus:ring-amber-500"
              />
              <span>Override duplicate records and re-import them</span>
            </label>
          </div>

          <div
            onDragOver={(e: React.DragEvent) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            onClick={() => fileRef?.current?.click?.()}
            className={`border-2 border-dashed rounded-xl p-12 text-center cursor-pointer transition-all ${
              dragging ? 'border-amber-500 bg-amber-50' : 'border-gray-300 hover:border-gray-400 hover:bg-muted/50'
            }`}
          >
            {uploading ? (
              <div className="flex flex-col items-center gap-3">
                <Loader2 className="h-12 w-12 text-amber-500 animate-spin" />
                <p className="text-lg font-medium">Processing CSV...</p>
                <p className="text-sm text-muted-foreground">Parsing rows, detecting duplicates, and importing records</p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3">
                <Upload className="h-12 w-12 text-muted-foreground" />
                <p className="text-lg font-medium">Drop your CSV file here</p>
                <p className="text-sm text-muted-foreground">or click to browse</p>
                <Button variant="outline" size="sm" className="mt-2" onClick={(e: any) => { e?.stopPropagation?.(); fileRef?.current?.click?.(); }}>Select File</Button>
              </div>
            )}
            <input
              ref={fileRef}
              type="file"
              accept=".csv"
              className="hidden"
              onChange={(e: any) => handleFile(e?.target?.files?.[0])}
            />
          </div>
        </CardContent>
      </Card>

      {mapInfo && (
        <Card className="shadow-md border-amber-300">
          <CardHeader><CardTitle className="text-base">Match your columns</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">We couldn&apos;t find every column automatically. Pick which column holds each value. RO date, RO number and billed hours are required.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {mapInfo.fields.map((f) => (
                <label key={f.key} className="text-sm grid gap-1">
                  <span>{f.label}{f.required ? ' *' : ''}</span>
                  <select
                    className="h-10 rounded-md border bg-white px-2"
                    value={mapping[f.key] ?? ''}
                    onChange={(e) => {
                      const v = e.target.value;
                      setMapping((m) => {
                        const n = { ...m };
                        if (v === '') delete n[f.key]; else n[f.key] = Number(v);
                        return n;
                      });
                    }}
                  >
                    <option value="">— none —</option>
                    {mapInfo.header.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
                  </select>
                </label>
              ))}
            </div>
            <Button
              disabled={uploading}
              onClick={() => pending.current && send(pending.current.text, pending.current.name, mapping)}
              className="bg-amber-500 hover:bg-amber-600"
            >Use these columns</Button>
          </CardContent>
        </Card>
      )}

      {result && (
        <Card className="shadow-md">
          <CardHeader><CardTitle className="text-base">Upload Results</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
              <StatBox icon={<FileText className="h-5 w-5 text-blue-500" />} label="Total Rows" value={String(result?.totalRows ?? 0)} />
              <StatBox icon={<CheckCircle className="h-5 w-5 text-green-500" />} label="Repair orders added" value={String(result?.newRecords ?? 0)} />
              <StatBox icon={<AlertTriangle className="h-5 w-5 text-amber-500" />} label="Duplicates" value={String(result?.duplicates ?? 0)} />
              <StatBox icon={<RefreshCw className="h-5 w-5 text-violet-500" />} label="Replaced" value={String(result?.overwritten ?? 0)} />
              <StatBox icon={<XCircle className="h-5 w-5 text-red-500" />} label="Rows skipped" value={String(result?.errors ?? 0)} />
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="shadow-sm">
        <CardContent className="p-5">
          <h3 className="font-medium mb-2">Expected CSV Format</h3>
          <p className="text-sm text-muted-foreground mb-3">Tekmetric → Shop Dashboard → My Hours → pick a date range → Download CSV. Columns are found automatically; these are the ones used:</p>
          <div className="flex flex-wrap gap-2">
            {['RO Completed Date', 'Repair Order Number', 'Billed Hours', 'Job', 'Category Name', 'Customer Name', 'Vehicle Description', 'Labor Sales'].map((col: string) => (
              <span key={col} className="bg-muted px-2 py-1 rounded text-xs font-mono">{col}</span>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function StatBox({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2 bg-muted/50 rounded-lg p-3">
      {icon}
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="font-bold">{value}</p>
      </div>
    </div>
  );
}
