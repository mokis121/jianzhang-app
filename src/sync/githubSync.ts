import { db } from '../db/ledgerDb';
import { buildSyncPayload, setLastSyncInfo } from '../db/repository';
import type { GitHubSyncConfig, SyncPayload } from '../types/ledger';
import { mergeSyncPayloads } from './mergePayload';

const DEFAULT_FILE_PATH = 'ledger-sync-v1.json';
const DEFAULT_BRANCH = 'main';
const CONFIG_PREFIX = 'JZCFG:';

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToUtf8(base64: string): string {
  const cleaned = base64.replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

export function parseRepoInput(raw: string): { owner: string; repo: string } | null {
  const trimmed = raw.trim().replace(/\.git$/i, '').replace(/\/+$/, '');
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/github\.com\/([^/\s]+)\/([^/\s]+)/i);
  if (urlMatch) {
    return { owner: urlMatch[1], repo: urlMatch[2] };
  }

  const slashMatch = trimmed.match(/^([^/\s]+)\/([^/\s]+)$/);
  if (slashMatch) {
    return { owner: slashMatch[1], repo: slashMatch[2] };
  }

  return null;
}

export function isGitHubConfigReady(cfg: GitHubSyncConfig): boolean {
  return Boolean(cfg.token.trim() && cfg.owner.trim() && cfg.repo.trim());
}

export function encodeSyncConfigPassphrase(cfg: GitHubSyncConfig): string {
  const payload = {
    t: cfg.token.trim(),
    o: cfg.owner.trim(),
    r: cfg.repo.trim(),
    b: cfg.branch.trim() || DEFAULT_BRANCH,
    p: cfg.filePath.trim() || DEFAULT_FILE_PATH,
  };
  return `${CONFIG_PREFIX}${utf8ToBase64(JSON.stringify(payload))}`;
}

export function decodeSyncConfigPassphrase(raw: string): GitHubSyncConfig {
  const trimmed = raw.trim();
  if (!trimmed.startsWith(CONFIG_PREFIX)) {
    throw new Error('配置口令格式不正确（需以 JZCFG: 开头）');
  }
  const json = base64ToUtf8(trimmed.slice(CONFIG_PREFIX.length));
  const parsed = JSON.parse(json) as {
    t?: string;
    o?: string;
    r?: string;
    b?: string;
    p?: string;
  };
  if (!parsed.t || !parsed.o || !parsed.r) {
    throw new Error('配置口令缺少必要字段');
  }
  return {
    token: parsed.t,
    owner: parsed.o,
    repo: parsed.r,
    branch: parsed.b || DEFAULT_BRANCH,
    filePath: parsed.p || DEFAULT_FILE_PATH,
  };
}

function buildHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token.trim()}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

async function fetchRemoteFile(
  cfg: GitHubSyncConfig,
): Promise<{ sha: string | null; payload: SyncPayload | null }> {
  const owner = encodeURIComponent(cfg.owner.trim());
  const repo = encodeURIComponent(cfg.repo.trim());
  const filePath = (cfg.filePath.trim() || DEFAULT_FILE_PATH)
    .split('/')
    .map(encodeURIComponent)
    .join('/');
  const branch = encodeURIComponent(cfg.branch.trim() || DEFAULT_BRANCH);

  const url = `https://api.github.com/repos/${owner}/${repo}/contents/${filePath}?ref=${branch}`;
  const resp = await fetch(url, {
    headers: buildHeaders(cfg.token),
    cache: 'no-store',
  });

  if (resp.status === 404) {
    return { sha: null, payload: null };
  }

  if (resp.status === 401 || resp.status === 403) {
    throw new Error('GitHub Token 无效或缺少该仓库的 Contents 读写权限');
  }

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`读取 GitHub 仓库失败 (${resp.status}): ${errText.slice(0, 120)}`);
  }

  const data = (await resp.json()) as {
    sha?: string;
    content?: string;
    encoding?: string;
  };

  let rawText = '';
  if (data.content && data.encoding === 'base64') {
    rawText = base64ToUtf8(data.content);
  } else if (data.sha) {
    // Fallback for files > 1MB via Git Blobs API
    const blobResp = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/git/blobs/${data.sha}`,
      { headers: buildHeaders(cfg.token), cache: 'no-store' },
    );
    if (!blobResp.ok) {
      throw new Error(`读取大账本文件失败 (${blobResp.status})`);
    }
    const blobData = (await blobResp.json()) as { content?: string };
    rawText = blobData.content ? base64ToUtf8(blobData.content) : '';
  }

  if (!rawText.trim()) {
    return { sha: data.sha ?? null, payload: null };
  }

  return {
    sha: data.sha ?? null,
    payload: JSON.parse(rawText) as SyncPayload,
  };
}

async function uploadRemoteFile(
  cfg: GitHubSyncConfig,
  payload: SyncPayload,
  sha: string | null,
): Promise<{ status: number; ok: boolean; errorText: string }> {
  const owner = encodeURIComponent(cfg.owner.trim());
  const repo = encodeURIComponent(cfg.repo.trim());
  const filePath = (cfg.filePath.trim() || DEFAULT_FILE_PATH)
    .split('/')
    .map(encodeURIComponent)
    .join('/');
  const branch = cfg.branch.trim() || DEFAULT_BRANCH;

  const url = `https://api.github.com/repos/${owner}/${repo}/contents/${filePath}`;
  const body: Record<string, string> = {
    message: `sync: ledger update (${new Date().toISOString()})`,
    content: utf8ToBase64(JSON.stringify(payload)),
    branch,
  };
  if (sha) {
    body.sha = sha;
  }

  const resp = await fetch(url, {
    method: 'PUT',
    headers: {
      ...buildHeaders(cfg.token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (resp.ok) {
    return { status: resp.status, ok: true, errorText: '' };
  }
  const errorText = await resp.text();
  return { status: resp.status, ok: false, errorText };
}

export async function applyPayloadToLocalDb(payload: SyncPayload): Promise<void> {
  await db.transaction('rw', db.transactions, db.categories, db.budgets, async () => {
    if (payload.transactions?.length) {
      await db.transactions.bulkPut(payload.transactions);
    }
    if (payload.categories?.length) {
      await db.categories.bulkPut(payload.categories);
    }
    if (payload.budgets?.length) {
      await db.budgets.bulkPut(payload.budgets);
    }
  });
}

export async function syncWithGitHub(
  cfg: GitHubSyncConfig,
  deviceId: string,
): Promise<{ syncAt: number; accountLabel: string; mergedCount: number }> {
  if (!isGitHubConfigReady(cfg)) {
    throw new Error('请先在设置中填写 GitHub 仓库与 Token');
  }

  const accountLabel = `${cfg.owner.trim()}/${cfg.repo.trim()}`;

  for (let attempt = 0; attempt < 2; attempt++) {
    const localPayload = await buildSyncPayload(deviceId);
    const { sha, payload: remotePayload } = await fetchRemoteFile(cfg);

    let finalPayload = localPayload;
    let shouldUpload = !sha;

    if (remotePayload && remotePayload.version === 1) {
      const mergeResult = mergeSyncPayloads(localPayload, remotePayload, deviceId);
      finalPayload = mergeResult.merged;
      if (mergeResult.changedLocal) {
        await applyPayloadToLocalDb(finalPayload);
      }
      shouldUpload = mergeResult.changedRemote;
    } else if (sha) {
      shouldUpload = true;
    }

    if (shouldUpload) {
      const putRes = await uploadRemoteFile(cfg, finalPayload, sha);
      if (putRes.status === 409 && attempt === 0) {
        // Remote SHA updated concurrently; retry merge once
        continue;
      }
      if (!putRes.ok) {
        if (putRes.status === 404) {
          throw new Error(
            `未找到仓库 ${accountLabel} 或分支 ${cfg.branch || DEFAULT_BRANCH}，请确认仓库已初始化且名称正确`,
          );
        }
        throw new Error(`上传同步文件到 GitHub 失败 (${putRes.status}): ${putRes.errorText.slice(0, 120)}`);
      }
    }

    const syncAt = Date.now();
    await setLastSyncInfo(syncAt, accountLabel);
    return {
      syncAt,
      accountLabel,
      mergedCount: finalPayload.transactions.filter((t) => !t.deletedAt).length,
    };
  }

  throw new Error('同步发生并发冲突，请稍后重试');
}
