import {
  Cloud,
  CloudOff,
  Copy,
  Download,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  LogOut,
  Monitor,
  Moon,
  Plus,
  RefreshCw,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { useState } from 'react';
import { useLedger } from '../context/ledgerStore';
import { CATEGORY_COLOR_POOL, CATEGORY_EMOJI_POOL } from '../data/defaultCategories';
import { buildSyncPayload, exportTransactionsCsv } from '../db/repository';
import {
  applyPayloadToLocalDb,
  decodeSyncConfigPassphrase,
  encodeSyncConfigPassphrase,
  isGitHubConfigReady,
  parseRepoInput,
} from '../sync/githubSync';
import type { AppSettings, SyncPayload, ThemeMode, TransactionType } from '../types/ledger';
import { generateId } from '../utils/format';

export function SettingsPage() {
  const {
    settings,
    updateSettings,
    syncStatus,
    triggerSync,
    disconnectSync,
    categories,
    saveCategory,
    deleteCategory,
    transactions,
    categoryMap,
    refreshData,
  } = useLedger();

  const [repoInput, setRepoInput] = useState(() =>
    settings.githubOwner && settings.githubRepo
      ? `${settings.githubOwner}/${settings.githubRepo}`
      : '',
  );
  const [tokenInput, setTokenInput] = useState(settings.githubToken);
  const [branchInput, setBranchInput] = useState(settings.githubBranch || 'main');
  const [showToken, setShowToken] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [passphraseInput, setPassphraseInput] = useState('');
  const [showPassphraseBox, setShowPassphraseBox] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const [newCatName, setNewCatName] = useState('');
  const [newCatType, setNewCatType] = useState<TransactionType>('expense');
  const [newCatIcon, setNewCatIcon] = useState('☕');
  const [newCatColor, setNewCatColor] = useState(CATEGORY_COLOR_POOL[0]);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);

  const showTempSyncNotice = (msg: string) => {
    setSyncNotice(msg);
    window.setTimeout(() => setSyncNotice(null), 2600);
  };

  const handleSaveAndSync = async (andSync = false) => {
    const parsedRepo = parseRepoInput(repoInput);
    if (!parsedRepo) {
      showTempSyncNotice('请按「用户名/仓库名」格式填写，或直接粘贴 GitHub 仓库网址');
      return;
    }
    if (!tokenInput.trim()) {
      showTempSyncNotice('请填写 GitHub Fine-grained Token');
      return;
    }

    const nextSettings: AppSettings = {
      ...settings,
      githubOwner: parsedRepo.owner,
      githubRepo: parsedRepo.repo,
      githubToken: tokenInput.trim(),
      githubBranch: branchInput.trim() || 'main',
    };
    await updateSettings(nextSettings);
    setRepoInput(`${parsedRepo.owner}/${parsedRepo.repo}`);

    if (andSync) {
      const ok = await triggerSync(nextSettings);
      if (ok) showTempSyncNotice('配置已保存并同步成功！');
    } else {
      showTempSyncNotice('GitHub 同步配置已保存');
    }
  };

  const handleCopyPassphrase = async () => {
    const parsedRepo = parseRepoInput(repoInput) ?? {
      owner: settings.githubOwner,
      repo: settings.githubRepo,
    };
    const cfg = {
      token: tokenInput.trim() || settings.githubToken,
      owner: parsedRepo.owner,
      repo: parsedRepo.repo,
      branch: branchInput.trim() || settings.githubBranch || 'main',
      filePath: settings.githubFilePath || 'ledger-sync-v1.json',
    };
    if (!isGitHubConfigReady(cfg)) {
      showTempSyncNotice('请先填好仓库与 Token 再生成配置口令');
      return;
    }
    const code = encodeSyncConfigPassphrase(cfg);
    try {
      await navigator.clipboard.writeText(code);
      showTempSyncNotice('已复制手机配置口令，发送到 iPhone 粘贴导入即可');
    } catch {
      setPassphraseInput(code);
      setShowPassphraseBox(true);
      showTempSyncNotice('已生成口令，请全选复制下方文本');
    }
  };

  const handleImportPassphrase = async () => {
    try {
      const cfg = decodeSyncConfigPassphrase(passphraseInput);
      const nextSettings: AppSettings = {
        ...settings,
        githubToken: cfg.token,
        githubOwner: cfg.owner,
        githubRepo: cfg.repo,
        githubBranch: cfg.branch,
        githubFilePath: cfg.filePath,
      };
      await updateSettings(nextSettings);
      setRepoInput(`${cfg.owner}/${cfg.repo}`);
      setTokenInput(cfg.token);
      setBranchInput(cfg.branch);
      setPassphraseInput('');
      setShowPassphraseBox(false);
      const ok = await triggerSync(nextSettings);
      showTempSyncNotice(ok ? '口令导入成功并已完成首次同步！' : '口令已导入，请点击立即同步');
    } catch (err) {
      showTempSyncNotice(err instanceof Error ? err.message : '配置口令解析失败');
    }
  };

  const handleAddCategory = async () => {
    const name = newCatName.trim();
    if (!name) return;
    const sameTypeCount = categories.filter((c) => c.type === newCatType).length;
    await saveCategory({
      id: `cat-${generateId().slice(0, 8)}`,
      name,
      type: newCatType,
      icon: newCatIcon,
      color: newCatColor,
      sortOrder: sameTypeCount + 1,
      isDefault: false,
    });
    setNewCatName('');
  };

  const handleExportJson = async () => {
    const payload = await buildSyncPayload(settings.deviceId);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `简账备份_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportAllCsv = async () => {
    const csv = await exportTransactionsCsv(transactions, categoryMap);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `简账全部流水_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJsonBackup = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as SyncPayload;
      if (parsed.version !== 1 || !Array.isArray(parsed.transactions)) {
        throw new Error('备份文件格式不正确');
      }
      await applyPayloadToLocalDb(parsed);
      await refreshData();
      setBackupNotice(`成功恢复 ${parsed.transactions.filter((t) => !t.deletedAt).length} 笔账单数据`);
    } catch (err) {
      setBackupNotice(err instanceof Error ? err.message : '恢复备份失败');
    }
  };

  const themeOptions: Array<{ value: ThemeMode; label: string; icon: typeof Sun }> = [
    { value: 'system', label: '跟随系统', icon: Monitor },
    { value: 'light', label: '浅色', icon: Sun },
    { value: 'dark', label: '深色', icon: Moon },
  ];

  const isConfigured = Boolean(
    settings.githubToken.trim() && settings.githubOwner.trim() && settings.githubRepo.trim(),
  );

  return (
    <div className="space-y-5">
      {/* GitHub Private Repo Sync Card */}
      <div className="rounded-3xl bg-white p-5 shadow-2xs ring-1 ring-zinc-200/60 dark:bg-zinc-900 dark:ring-zinc-800">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              {syncStatus.state === 'offline' ? (
                <CloudOff className="h-5 w-5" />
              ) : (
                <Cloud className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                GitHub 私有仓库同步（免费 · 免绑卡）
              </h2>
              <p className="text-xs text-zinc-400">
                {syncStatus.accountLabel
                  ? `已关联仓库：${syncStatus.accountLabel}`
                  : '配置一次永久自动同步，每次同步都在私有仓库保留历史快照'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleSaveAndSync(true)}
              disabled={syncStatus.state === 'syncing'}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-600 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${syncStatus.state === 'syncing' ? 'animate-spin' : ''}`}
              />
              {syncStatus.state === 'syncing' ? '同步中...' : '立即同步'}
            </button>
            {isConfigured && (
              <button
                type="button"
                onClick={() => {
                  void disconnectSync();
                  setRepoInput('');
                  setTokenInput('');
                }}
                className="flex items-center gap-1 rounded-xl bg-zinc-100 px-3 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300"
              >
                <LogOut className="h-3.5 w-3.5" />
                解绑
              </button>
            )}
          </div>
        </div>

        {syncStatus.lastSyncAt && (
          <div className="mt-3 text-xs text-zinc-400">
            上次同步：{new Date(syncStatus.lastSyncAt).toLocaleString('zh-CN')}
          </div>
        )}
        {syncStatus.lastError && (
          <div className="mt-3 rounded-2xl bg-rose-50 px-3.5 py-2 text-xs text-rose-600 dark:bg-rose-950/40 dark:text-rose-400">
            {syncStatus.lastError}
          </div>
        )}
        {syncNotice && (
          <div className="mt-3 rounded-2xl bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
            {syncNotice}
          </div>
        )}

        <div className="mt-4 space-y-3 border-t border-zinc-100 pt-4 dark:border-zinc-800">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
              仓库与访问令牌（Token 仅存当前设备本地）
            </span>
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className="flex items-center gap-1 text-xs font-medium text-emerald-600 hover:underline dark:text-emerald-400"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              4 步免费配置教程
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              type="text"
              value={repoInput}
              onChange={(e) => setRepoInput(e.target.value)}
              placeholder="用户名/仓库名 或 仓库链接"
              className="sm:col-span-2 rounded-xl bg-zinc-100 px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:ring-2 focus:ring-emerald-500/40 focus:outline-none dark:bg-zinc-800 dark:text-zinc-100"
            />
            <input
              type="text"
              value={branchInput}
              onChange={(e) => setBranchInput(e.target.value)}
              placeholder="分支 (默认 main)"
              className="rounded-xl bg-zinc-100 px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:ring-2 focus:ring-emerald-500/40 focus:outline-none dark:bg-zinc-800 dark:text-zinc-100"
            />
          </div>

          <div className="flex gap-2">
            <div className="relative flex-1">
              <input
                type={showToken ? 'text' : 'password'}
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="粘贴 GitHub Token（如 github_pat_...）"
                className="w-full rounded-xl bg-zinc-100 py-2 pr-9 pl-3 text-xs text-zinc-900 placeholder:text-zinc-400 focus:ring-2 focus:ring-emerald-500/40 focus:outline-none dark:bg-zinc-800 dark:text-zinc-100"
              />
              <button
                type="button"
                onClick={() => setShowToken((v) => !v)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
                aria-label="显示或隐藏 Token"
              >
                {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <button
              type="button"
              onClick={() => void handleSaveAndSync(false)}
              className="rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
            >
              仅保存
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
              <input
                type="checkbox"
                checked={settings.autoSync}
                onChange={(e) => void updateSettings({ autoSync: e.target.checked })}
                className="h-4 w-4 rounded accent-emerald-500"
              />
              记账/修改后自动后台同步（打开页面也会自动拉取更新）
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyPassphrase()}
                className="flex items-center gap-1 rounded-xl bg-zinc-100 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-200"
              >
                <Copy className="h-3.5 w-3.5" />
                复制手机配置口令
              </button>
              <button
                type="button"
                onClick={() => setShowPassphraseBox((v) => !v)}
                className="flex items-center gap-1 rounded-xl bg-zinc-100 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-200"
              >
                <KeyRound className="h-3.5 w-3.5" />
                导入配置口令
              </button>
            </div>
          </div>

          {showPassphraseBox && (
            <div className="flex gap-2 rounded-2xl bg-zinc-50 p-3 dark:bg-zinc-950">
              <input
                type="text"
                value={passphraseInput}
                onChange={(e) => setPassphraseInput(e.target.value)}
                placeholder="粘贴电脑端复制的 JZCFG:... 口令"
                className="flex-1 rounded-xl bg-white px-3 py-2 text-xs ring-1 ring-zinc-200 focus:outline-none dark:bg-zinc-900 dark:ring-zinc-800"
              />
              <button
                type="button"
                onClick={() => void handleImportPassphrase()}
                className="rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-600"
              >
                一键导入并同步
              </button>
            </div>
          )}

          {showGuide && (
            <div className="mt-2 rounded-2xl bg-zinc-50 p-4 text-xs leading-relaxed text-zinc-600 dark:bg-zinc-950 dark:text-zinc-400">
              <div className="font-semibold text-zinc-800 dark:text-zinc-200">
                GitHub 私有仓库配置步骤（永久免费、无需银行卡）：
              </div>
              <ol className="mt-2 list-decimal space-y-1.5 pl-4">
                <li>
                  打开 <span className="font-medium">github.com</span> 新建一个仓库（例如{' '}
                  <code className="rounded bg-zinc-200/70 px-1 dark:bg-zinc-800">my-ledger</code>
                  ），可见性务必选 <strong>Private（私有）</strong>，并勾选{' '}
                  <strong>Add a README file</strong>（这样会自动创建 <code>main</code> 分支）。
                </li>
                <li>
                  点击右上角头像 → <strong>Settings</strong> → 左侧最底部的{' '}
                  <strong>Developer settings</strong> →{' '}
                  <strong>Personal access tokens → Fine-grained tokens</strong> →{' '}
                  <strong>Generate new token</strong>。
                </li>
                <li>
                  <strong>Expiration</strong> 可选 1 年（或自定义不过期）；
                  <strong>Repository access</strong> 选 <strong>Only select repositories</strong> 并选中刚建的私有仓库。
                </li>
                <li>
                  展开下方 <strong>Permissions → Repository permissions</strong>，把{' '}
                  <strong>Contents</strong> 设为 <strong>Read and write</strong>，点击生成后复制{' '}
                  <code>github_pat_...</code> 粘贴到上方并点「立即同步」。
                </li>
                <li>
                  电脑配好后点击「<strong>复制手机配置口令</strong>」，发送到你的 iPhone 在此处「导入配置口令」即可一秒配好！
                </li>
              </ol>
            </div>
          )}
        </div>
      </div>

      {/* Appearance & Local Backup */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-3xl bg-white p-5 shadow-2xs ring-1 ring-zinc-200/60 dark:bg-zinc-900 dark:ring-zinc-800">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">外观主题</h3>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {themeOptions.map((opt) => {
              const Icon = opt.icon;
              const active = settings.theme === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => void updateSettings({ theme: opt.value })}
                  className={`flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-zinc-900 text-white dark:bg-emerald-500 dark:text-zinc-950'
                      : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-3xl bg-white p-5 shadow-2xs ring-1 ring-zinc-200/60 dark:bg-zinc-900 dark:ring-zinc-800">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            本地导出与备份
          </h3>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleExportAllCsv()}
              className="flex items-center gap-1.5 rounded-xl bg-zinc-100 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-200"
            >
              <Download className="h-3.5 w-3.5" />
              导出全部 CSV
            </button>
            <button
              type="button"
              onClick={() => void handleExportJson()}
              className="flex items-center gap-1.5 rounded-xl bg-zinc-100 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-200"
            >
              <Download className="h-3.5 w-3.5" />
              导出 JSON 完整备份
            </button>
            <label className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-zinc-100 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-200">
              <Upload className="h-3.5 w-3.5" />
              从 JSON 恢复
              <input
                type="file"
                accept=".json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleImportJsonBackup(file);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
          {backupNotice && (
            <p className="mt-2.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              {backupNotice}
            </p>
          )}
        </div>
      </div>

      {/* Category Management */}
      <div className="rounded-3xl bg-white p-5 shadow-2xs ring-1 ring-zinc-200/60 dark:bg-zinc-900 dark:ring-zinc-800">
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">自定义收支分类</h3>

        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-zinc-50 p-3 dark:bg-zinc-950/60">
          <select
            value={newCatType}
            onChange={(e) => setNewCatType(e.target.value as TransactionType)}
            className="rounded-xl bg-white px-2.5 py-2 text-xs font-medium ring-1 ring-zinc-200 dark:bg-zinc-900 dark:ring-zinc-800"
          >
            <option value="expense">支出分类</option>
            <option value="income">收入分类</option>
          </select>

          <select
            value={newCatIcon}
            onChange={(e) => setNewCatIcon(e.target.value)}
            className="rounded-xl bg-white px-2.5 py-2 text-base ring-1 ring-zinc-200 dark:bg-zinc-900 dark:ring-zinc-800"
          >
            {CATEGORY_EMOJI_POOL.map((em) => (
              <option key={em} value={em}>
                {em}
              </option>
            ))}
          </select>

          <input
            type="color"
            value={newCatColor}
            onChange={(e) => setNewCatColor(e.target.value)}
            className="h-9 w-9 cursor-pointer rounded-xl border-0 bg-transparent p-0"
            title="分类颜色"
          />

          <input
            type="text"
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            placeholder="新分类名称（如：咖啡、宠物）"
            className="min-w-[160px] flex-1 rounded-xl bg-white px-3 py-2 text-xs ring-1 ring-zinc-200 focus:outline-none dark:bg-zinc-900 dark:ring-zinc-800"
          />

          <button
            type="button"
            onClick={() => void handleAddCategory()}
            className="flex items-center gap-1 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-600"
          >
            <Plus className="h-3.5 w-3.5" />
            添加分类
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="flex items-center justify-between rounded-2xl bg-zinc-50 px-3 py-2 dark:bg-zinc-800/50"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="text-base">{cat.icon}</span>
                <span className="truncate text-xs font-medium text-zinc-800 dark:text-zinc-200">
                  {cat.name}
                </span>
                <span className="text-[10px] text-zinc-400">
                  {cat.type === 'expense' ? '支' : '收'}
                </span>
              </div>
              {!cat.isDefault && (
                <button
                  type="button"
                  onClick={() => void deleteCategory(cat.id)}
                  className="rounded-lg p-1 text-zinc-400 hover:text-rose-500"
                  aria-label="删除分类"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
