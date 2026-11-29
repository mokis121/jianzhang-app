import { CheckCircle2, FileSpreadsheet, UploadCloud } from 'lucide-react';
import { useState } from 'react';
import { useLedger } from '../context/ledgerStore';
import { getExistingExternalIds } from '../db/repository';
import { parseBillFile, type BillParseSummary, type ParsedBillRow } from '../utils/billParser';
import { formatCents } from '../utils/format';

export function ImportPage() {
  const { categories, importTxs, settings } = useLedger();

  const [dragging, setDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [summary, setSummary] = useState<BillParseSummary | null>(null);
  const [rows, setRows] = useState<ParsedBillRow[]>([]);
  const [importedMsg, setImportedMsg] = useState<string | null>(null);

  const handleFile = async (file: File) => {
    setParsing(true);
    setErrorMsg(null);
    setImportedMsg(null);
    try {
      const existingIds = await getExistingExternalIds();
      const result = await parseBillFile(file, categories, existingIds);
      setSummary(result);
      setRows(result.rows);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '账单解析失败');
      setSummary(null);
      setRows([]);
    } finally {
      setParsing(false);
    }
  };

  const toggleRow = (tempId: string) => {
    setRows((prev) =>
      prev.map((r) => (r.tempId === tempId ? { ...r, selected: !r.selected } : r)),
    );
  };

  const changeRowCategory = (tempId: string, categoryId: string) => {
    setRows((prev) =>
      prev.map((r) => (r.tempId === tempId ? { ...r, categoryId } : r)),
    );
  };

  const toggleAllNew = (checked: boolean) => {
    setRows((prev) =>
      prev.map((r) => (r.isDuplicate ? r : { ...r, selected: checked })),
    );
  };

  const selectedRows = rows.filter((r) => r.selected);

  const handleConfirmImport = async () => {
    if (selectedRows.length === 0) return;
    const count = await importTxs(
      selectedRows.map((r) => ({
        type: r.type,
        amountCents: r.amountCents,
        categoryId: r.categoryId,
        date: r.date,
        time: r.time,
        note: r.note,
        source: r.source,
        externalId: r.externalId,
      })),
    );
    setImportedMsg(`成功导入 ${count} 笔账单到本地账本！`);
    setSummary(null);
    setRows([]);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-3xl bg-white p-6 shadow-2xs ring-1 ring-zinc-200/60 dark:bg-zinc-900 dark:ring-zinc-800">
        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
          微信 / 支付宝账单导入
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
          文件仅在你的浏览器本地解析，不会上传到任何第三方服务器。系统会自动识别「微信支付账单 (.csv / .xlsx)」与「支付宝交易明细 (.csv)」，自动匹配分类并根据官方交易单号去重。
        </p>

        {/* Dropzone */}
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) void handleFile(file);
          }}
          className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed px-6 py-10 text-center transition ${
            dragging
              ? 'border-emerald-500 bg-emerald-50/60 dark:bg-emerald-950/20'
              : 'border-zinc-200 bg-zinc-50/70 hover:border-emerald-400 dark:border-zinc-700 dark:bg-zinc-950/40'
          }`}
        >
          <UploadCloud className="h-9 w-9 text-emerald-500" />
          <div className="mt-3 text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            {parsing ? '正在本地解析账单...' : '点击选择或拖入微信 / 支付宝账单文件'}
          </div>
          <div className="mt-1 text-xs text-zinc-400">支持 .csv、.xlsx、.xls 格式</div>
          <input
            type="file"
            accept=".csv,.xlsx,.xls"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleFile(file);
              e.target.value = '';
            }}
          />
        </label>

        {errorMsg && (
          <div className="mt-4 rounded-2xl bg-rose-50 px-4 py-3 text-xs font-medium text-rose-600 dark:bg-rose-950/40 dark:text-rose-400">
            {errorMsg}
          </div>
        )}

        {importedMsg && (
          <div className="mt-4 flex items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {importedMsg}
          </div>
        )}
      </div>

      {/* Preview Table */}
      {summary && (
        <div className="overflow-hidden rounded-3xl bg-white shadow-2xs ring-1 ring-zinc-200/60 dark:bg-zinc-900 dark:ring-zinc-800">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 px-5 py-4 dark:border-zinc-800">
            <div className="flex items-center gap-2.5">
              <FileSpreadsheet className="h-5 w-5 text-emerald-500" />
              <div>
                <div className="text-sm font-semibold">
                  识别来源：{summary.source === 'wechat' ? '微信支付账单' : '支付宝账单'}
                </div>
                <div className="text-xs text-zinc-400">
                  解析 {rows.length} 笔有效收支 · 自动跳过 {summary.skippedCount} 笔不计收支/退款 · 检测到 {summary.duplicateCount} 笔重复
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => toggleAllNew(true)}
                className="rounded-xl bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-200"
              >
                全选新账单
              </button>
              <button
                type="button"
                onClick={() => toggleAllNew(false)}
                className="rounded-xl bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-200"
              >
                全不选
              </button>
              <button
                type="button"
                disabled={selectedRows.length === 0}
                onClick={() => void handleConfirmImport()}
                className="rounded-xl bg-emerald-500 px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-600 disabled:opacity-40"
              >
                确认导入 ({selectedRows.length})
              </button>
            </div>
          </div>

          <div className="max-h-[55vh] overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-zinc-50 text-zinc-500 dark:bg-zinc-950 dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-2.5">导入</th>
                  <th className="px-3 py-2.5">日期</th>
                  <th className="px-3 py-2.5">分类</th>
                  <th className="px-3 py-2.5">备注 / 对方</th>
                  <th className="px-4 py-2.5 text-right">金额</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {rows.map((row) => {
                  const typeCats = categories.filter((c) => c.type === row.type);
                  return (
                    <tr
                      key={row.tempId}
                      className={row.isDuplicate ? 'opacity-50' : 'hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30'}
                    >
                      <td className="px-4 py-2.5">
                        <input
                          type="checkbox"
                          checked={row.selected}
                          onChange={() => toggleRow(row.tempId)}
                          className="h-4 w-4 rounded accent-emerald-500"
                        />
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-zinc-500">
                        {row.date} {row.time}
                        {row.isDuplicate && (
                          <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                            已存在
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <select
                          value={row.categoryId}
                          onChange={(e) => changeRowCategory(row.tempId, e.target.value)}
                          className="rounded-lg bg-zinc-100 px-2 py-1 text-xs dark:bg-zinc-800"
                        >
                          {typeCats.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.icon} {c.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="max-w-[260px] truncate px-3 py-2.5 text-zinc-700 dark:text-zinc-300">
                        {row.note || '-'}
                      </td>
                      <td
                        className={`whitespace-nowrap px-4 py-2.5 text-right font-semibold tabular-nums ${
                          row.type === 'income'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-zinc-900 dark:text-zinc-100'
                        }`}
                      >
                        {row.type === 'income' ? '+' : '-'}
                        {formatCents(row.amountCents, settings.defaultCurrencySymbol)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
