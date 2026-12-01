import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from '../../data/defaultCategories';
import {
  decodeSyncConfigPassphrase,
  encodeSyncConfigPassphrase,
  parseRepoInput,
} from '../../sync/githubSync';
import { mergeSyncPayloads } from '../../sync/mergePayload';
import type { SyncPayload } from '../../types/ledger';
import { parseCsvBillText } from '../billParser';
import { evaluateExpression, expressionToCents } from '../calculator';
import { getNoteSuggestions } from '../noteSuggestions';

describe('calculator evaluator', () => {
  it('evaluates basic arithmetic expressions', () => {
    expect(evaluateExpression('35+12.5')).toBe(47.5);
    expect(evaluateExpression('100-23.45')).toBe(76.55);
    expect(evaluateExpression('12*3+4')).toBe(40);
    expect(evaluateExpression('10/4')).toBe(2.5);
  });

  it('handles trailing operators safely for live preview', () => {
    expect(evaluateExpression('18.5+')).toBe(18.5);
    expect(expressionToCents('18.5+')).toBe(1850);
    expect(expressionToCents('0')).toBeNull();
    expect(expressionToCents('10/0')).toBeNull();
  });
});

describe('WeChat and Alipay CSV parser', () => {
  it('parses WeChat CSV with metadata rows and skips neutral entries', () => {
    const sampleWechat = [
      '微信支付账单明细,,,,,,,,',
      '微信昵称：测试,,,,,,,,',
      '----------------------微信支付账单明细列表--------------------,,,,,,,,',
      '交易时间,交易类型,交易对方,商品,收/支,金额(元),支付方式,当前状态,交易单号,商户单号,备注',
      '2026-11-26 12:30:00,商户消费,瑞幸咖啡,生椰拿铁,支出,¥18.50,零钱,支付成功,WX001,M001,/',
      '2026-11-26 13:00:00,零钱提现,零钱,/,/,¥100.00,零钱,已到账,WX002,M002,/',
      '2026-11-26 18:10:00,微信红包,朋友,/,收入,¥50.00,零钱,已存入零钱,WX003,M003,生日快乐',
    ].join('\n');

    const res = parseCsvBillText(sampleWechat, DEFAULT_CATEGORIES, new Set(['wechat:WX999']));
    expect(res.source).toBe('wechat');
    expect(res.skippedCount).toBe(1);
    expect(res.rows).toHaveLength(2);
    expect(res.rows[0].categoryId).toBe('cat-food');
    expect(res.rows[0].amountCents).toBe(1850);
    expect(res.rows[1].type).toBe('income');
    expect(res.rows[1].categoryId).toBe('cat-redpacket');
  });

  it('parses Alipay CSV and flags duplicates by order ID', () => {
    const sampleAlipay = [
      '支付宝交易记录明细查询,,,,,,,,,,',
      '账号: test@example.com,,,,,,,,,,',
      '交易时间,交易分类,交易对方,对方账号,商品说明,收/支,金额,收/付款方式,交易状态,交易订单号,商家订单号,备注',
      '2026-11-25 08:45:00,交通出行,滴滴出行,didi,快车车费,支出,26.80,花呗,交易成功,ALI1001,S1,',
      '2026-11-25 09:00:00,餐饮美食,星巴克,sbux,美式咖啡,支出,32.00,余额宝,交易成功,ALI1002,S2,',
    ].join('\n');

    const res = parseCsvBillText(sampleAlipay, DEFAULT_CATEGORIES, new Set(['alipay:ALI1001']));
    expect(res.source).toBe('alipay');
    expect(res.duplicateCount).toBe(1);
    expect(res.rows[0].isDuplicate).toBe(true);
    expect(res.rows[0].selected).toBe(false);
    expect(res.rows[0].categoryId).toBe('cat-transport');
    expect(res.rows[1].isDuplicate).toBe(false);
    expect(res.rows[1].selected).toBe(true);
    expect(res.rows[1].categoryId).toBe('cat-food');
  });
});

describe('Google Drive sync payload merge', () => {
  it('merges disjoint records and resolves conflicts by newest updatedAt', () => {
    const local: SyncPayload = {
      version: 1,
      exportedAt: 2000,
      deviceId: 'pc',
      categories: [],
      budgets: [],
      transactions: [
        {
          id: 't1',
          type: 'expense',
          amountCents: 1000,
          categoryId: 'cat-food',
          date: '2026-11-25',
          note: 'old note',
          tags: [],
          source: 'manual',
          createdAt: 1000,
          updatedAt: 1000,
          deletedAt: null,
        },
        {
          id: 't2',
          type: 'expense',
          amountCents: 2000,
          categoryId: 'cat-transport',
          date: '2026-11-26',
          note: 'pc only',
          tags: [],
          source: 'manual',
          createdAt: 1500,
          updatedAt: 1500,
          deletedAt: null,
        },
      ],
    };

    const remote: SyncPayload = {
      version: 1,
      exportedAt: 2000,
      deviceId: 'ios',
      categories: [],
      budgets: [],
      transactions: [
        {
          id: 't1',
          type: 'expense',
          amountCents: 1200,
          categoryId: 'cat-food',
          date: '2026-11-25',
          note: 'edited on ios',
          tags: [],
          source: 'manual',
          createdAt: 1000,
          updatedAt: 2500,
          deletedAt: null,
        },
        {
          id: 't3',
          type: 'income',
          amountCents: 50000,
          categoryId: 'cat-salary',
          date: '2026-11-26',
          note: 'ios only',
          tags: [],
          source: 'manual',
          createdAt: 1800,
          updatedAt: 1800,
          deletedAt: null,
        },
      ],
    };

    const result = mergeSyncPayloads(local, remote, 'pc');
    expect(result.changedLocal).toBe(true);
    expect(result.changedRemote).toBe(true);
    expect(result.merged.transactions).toHaveLength(3);

    const t1 = result.merged.transactions.find((t) => t.id === 't1');
    expect(t1?.amountCents).toBe(1200);
    expect(t1?.note).toBe('edited on ios');
  });
});

describe('GitHub sync helpers', () => {
  it('parses owner/repo from slug and URL formats', () => {
    expect(parseRepoInput('alice/my-ledger')).toEqual({ owner: 'alice', repo: 'my-ledger' });
    expect(parseRepoInput('https://github.com/alice/my-ledger.git')).toEqual({
      owner: 'alice',
      repo: 'my-ledger',
    });
    expect(parseRepoInput('invalid')).toBeNull();
  });

  it('round-trips sync configuration passphrase', () => {
    const code = encodeSyncConfigPassphrase({
      token: 'github_pat_abc123',
      owner: 'alice',
      repo: 'my-ledger',
      branch: 'main',
      filePath: '账本/ledger-sync-v1.json',
    });
    expect(code.startsWith('JZCFG:')).toBe(true);
    expect(decodeSyncConfigPassphrase(code)).toEqual({
      token: 'github_pat_abc123',
      owner: 'alice',
      repo: 'my-ledger',
      branch: 'main',
      filePath: '账本/ledger-sync-v1.json',
    });
  });
});

describe('note input memory suggestions', () => {
  const sampleTxs = [
    {
      id: '1',
      type: 'expense' as const,
      amountCents: 2000,
      categoryId: 'cat-shopping',
      date: '2026-11-29',
      note: '烟',
      tags: [],
      source: 'manual' as const,
      createdAt: 1000,
      updatedAt: 1000,
      deletedAt: null,
    },
    {
      id: '2',
      type: 'expense' as const,
      amountCents: 2500,
      categoryId: 'cat-shopping',
      date: '2026-11-30',
      note: '烟+水',
      tags: [],
      source: 'manual' as const,
      createdAt: 2000,
      updatedAt: 2000,
      deletedAt: null,
    },
    {
      id: '3',
      type: 'expense' as const,
      amountCents: 2000,
      categoryId: 'cat-shopping',
      date: '2026-12-01',
      note: '烟',
      tags: [],
      source: 'manual' as const,
      createdAt: 3000,
      updatedAt: 3000,
      deletedAt: null,
    },
    {
      id: '4',
      type: 'expense' as const,
      amountCents: 1800,
      categoryId: 'cat-food',
      date: '2026-12-01',
      note: '瑞幸咖啡',
      tags: [],
      source: 'manual' as const,
      createdAt: 4000,
      updatedAt: 4000,
      deletedAt: null,
    },
  ];

  it('returns frequent notes for the selected category when query is empty', () => {
    expect(getNoteSuggestions(sampleTxs, 'cat-shopping', 'expense', '')).toEqual(['烟', '烟+水']);
    expect(getNoteSuggestions(sampleTxs, 'cat-food', 'expense', '')).toEqual(['瑞幸咖啡']);
  });

  it('filters notes by query and prioritizes prefix and category match', () => {
    expect(getNoteSuggestions(sampleTxs, 'cat-shopping', 'expense', '烟')).toEqual(['烟', '烟+水']);
    expect(getNoteSuggestions(sampleTxs, 'cat-shopping', 'expense', '水')).toEqual(['烟+水']);
  });
});
