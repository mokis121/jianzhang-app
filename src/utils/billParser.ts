import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type { Category, TransactionSource, TransactionType } from '../types/ledger';

export interface ParsedBillRow {
  tempId: string;
  source: Exclude<TransactionSource, 'manual'>;
  externalId: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  type: TransactionType;
  amountCents: number;
  categoryId: string;
  counterparty: string;
  itemDesc: string;
  note: string;
  status: string;
  isDuplicate: boolean;
  selected: boolean;
}

export interface BillParseSummary {
  source: Exclude<TransactionSource, 'manual'>;
  rows: ParsedBillRow[];
  skippedCount: number;
  duplicateCount: number;
}

const KEYWORD_CATEGORY_RULES: Array<{
  type: TransactionType;
  categoryId: string;
  keywords: string[];
}> = [
  {
    type: 'expense',
    categoryId: 'cat-food',
    keywords: [
      '餐饮', '美食', '外卖', '美团', '饿了么', '星巴克', '瑞幸', 'luckin', '库迪', '蜜雪',
      '霸王茶姬', '喜茶', '奈雪', '麦当劳', '肯德基', '汉堡', '火锅', '烧烤', '拉面',
      '早餐', '午餐', '晚餐', '食堂', '咖啡', '奶茶', '面包', '烘焙', '便利店', '7-11', '罗森', '全家',
    ],
  },
  {
    type: 'expense',
    categoryId: 'cat-transport',
    keywords: [
      '交通', '出行', '地铁', '公交', '滴滴', '高德', '打车', '网约车', '出租车', '哈啰',
      '青桔', '美团单车', '高铁', '铁路', '12306', '火车', '航空', '机票', '加油', '中石化',
      '中石油', '停车', '高速', 'etc', '充电桩',
    ],
  },
  {
    type: 'expense',
    categoryId: 'cat-grocery',
    keywords: [
      '日用', '超市', '盒马', '山姆', '沃尔玛', '永辉', '大润发', '物美', '生鲜', '买菜',
      '菜市场', '叮咚', '朴朴', '百货', '生活用品',
    ],
  },
  {
    type: 'expense',
    categoryId: 'cat-shopping',
    keywords: [
      '购物', '服饰', '淘宝', '天猫', '京东', '拼多多', '抖音', '得物', '唯品会', '小红书',
      '优衣库', 'zara', 'nike', 'apple', '数码', '家电', '护肤', '美妆',
    ],
  },
  {
    type: 'expense',
    categoryId: 'cat-housing',
    keywords: [
      '房租', '租金', '物业', '水费', '电费', '燃气', '暖气', '宽带', '水电煤', '住房', '居家', '家居',
    ],
  },
  {
    type: 'expense',
    categoryId: 'cat-communication',
    keywords: ['充值', '话费', '中国移动', '中国联通', '中国电信', '流量', '通讯'],
  },
  {
    type: 'expense',
    categoryId: 'cat-entertainment',
    keywords: [
      '娱乐', '电影', '猫眼', '淘票票', '腾讯视频', '爱奇艺', '优酷', 'bilibili', 'b站',
      '网易云', 'qq音乐', 'steam', '游戏', 'ktv', '会员', 'netflix', 'spotify',
    ],
  },
  {
    type: 'expense',
    categoryId: 'cat-medical',
    keywords: ['医疗', '医院', '药房', '大药房', '药店', '门诊', '体检', '挂号', '医保', '诊所', '牙科'],
  },
  {
    type: 'expense',
    categoryId: 'cat-education',
    keywords: ['学习', '教育', '培训', '书店', '图书', '课程', '学费', '文具'],
  },
  {
    type: 'expense',
    categoryId: 'cat-travel',
    keywords: ['酒店', '民宿', '携程', '去哪儿', '飞猪', '同程', '景区', '门票', '旅游', '旅行'],
  },
  {
    type: 'expense',
    categoryId: 'cat-social',
    keywords: ['红包', '转账', '亲属卡', '礼物', '鲜花', '人情', '礼金'],
  },
  {
    type: 'income',
    categoryId: 'cat-salary',
    keywords: ['工资', '薪资', '代发', '薪酬'],
  },
  {
    type: 'income',
    categoryId: 'cat-bonus',
    keywords: ['奖金', '年终', '绩效', '津贴', '补贴'],
  },
  {
    type: 'income',
    categoryId: 'cat-invest',
    keywords: ['理财', '利息', '分红', '收益', '基金', '余额宝', '零钱通'],
  },
  {
    type: 'income',
    categoryId: 'cat-refund',
    keywords: ['退款', '退回', '报销', '理赔', '返现'],
  },
  {
    type: 'income',
    categoryId: 'cat-redpacket',
    keywords: ['微信红包', '红包', '转账'],
  },
];

export function guessCategoryId(
  type: TransactionType,
  text: string,
  categories: Category[],
): string {
  const normalized = text.toLowerCase();
  const available = categories.filter((c) => c.type === type && !c.deletedAt);
  const availableIds = new Set(available.map((c) => c.id));

  // 1. Match user category names directly
  for (const cat of available) {
    if (normalized.includes(cat.name.toLowerCase())) {
      return cat.id;
    }
  }

  // 2. Match builtin keyword rules
  for (const rule of KEYWORD_CATEGORY_RULES) {
    if (rule.type !== type) continue;
    if (!availableIds.has(rule.categoryId)) continue;
    if (rule.keywords.some((kw) => normalized.includes(kw))) {
      return rule.categoryId;
    }
  }

  // 3. Fallback to "other" or first category of type
  const fallbackId = type === 'expense' ? 'cat-other-expense' : 'cat-other-income';
  if (availableIds.has(fallbackId)) return fallbackId;
  return available[0]?.id ?? fallbackId;
}

function decodeBufferSmart(buffer: ArrayBuffer): string {
  const utf8Text = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
  const hasGarbled = utf8Text.includes('\uFFFD');
  const looksValid =
    utf8Text.includes('交易时间') ||
    utf8Text.includes('交易创建时间') ||
    utf8Text.includes('微信支付') ||
    utf8Text.includes('支付宝');

  if (!hasGarbled && looksValid) {
    return utf8Text.replace(/^\uFEFF/, '');
  }

  try {
    const gbText = new TextDecoder('gb18030', { fatal: false }).decode(buffer);
    if (
      gbText.includes('交易时间') ||
      gbText.includes('交易创建时间') ||
      gbText.includes('支付宝') ||
      gbText.includes('微信支付')
    ) {
      return gbText.replace(/^\uFEFF/, '');
    }
  } catch {
    // fallback to utf8
  }
  return utf8Text.replace(/^\uFEFF/, '');
}

function parseDateTime(raw: string): { date: string; time: string } | null {
  const cleaned = (raw ?? '').trim().replace(/\//g, '-');
  const match = cleaned.match(/(\d{4}-\d{1,2}-\d{1,2})(?:\s+(\d{1,2}:\d{2}))?/);
  if (!match) return null;
  const parts = match[1].split('-');
  const date = `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
  const time = match[2] ? match[2].padStart(5, '0') : '00:00';
  return { date, time };
}

function parseAmountToCents(raw: string | number): number {
  const str = String(raw ?? '')
    .replace(/[¥￥,\s]/g, '')
    .trim();
  const num = Number(str);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num * 100);
}

function buildRowsFromMatrix(
  matrix: string[][],
  categories: Category[],
  existingExternalIds: Set<string>,
  fileNameHint = '',
): BillParseSummary {
  // Locate the real table header row
  let headerIdx = -1;
  for (let i = 0; i < Math.min(matrix.length, 40); i++) {
    const rowText = matrix[i].map((c) => String(c ?? '').trim()).join('|');
    if (
      (rowText.includes('交易时间') || rowText.includes('交易创建时间')) &&
      (rowText.includes('收/支') || rowText.includes('金额'))
    ) {
      headerIdx = i;
      break;
    }
  }

  if (headerIdx === -1) {
    throw new Error('未识别到微信或支付宝账单表头，请确认上传的是官方导出的原始 CSV 或 Excel 文件');
  }

  const headers = matrix[headerIdx].map((h) => String(h ?? '').trim());
  const fullMetaText = matrix
    .slice(0, headerIdx)
    .flat()
    .join(' ');

  let source: Exclude<TransactionSource, 'manual'> = 'wechat';
  if (
    fullMetaText.includes('支付宝') ||
    headers.includes('交易订单号') ||
    headers.includes('商品说明') ||
    headers.includes('交易分类') ||
    fileNameHint.toLowerCase().includes('alipay') ||
    fileNameHint.includes('支付宝')
  ) {
    source = 'alipay';
  }

  const colIdx = (candidates: string[]) =>
    headers.findIndex((h) => candidates.some((c) => h === c || h.includes(c)));

  const idxTime = colIdx(['交易时间', '付款时间', '交易创建时间']);
  const idxType = colIdx(['收/支']);
  const idxAmount = colIdx(['金额(元)', '金额（元）', '金额']);
  const idxCounterparty = colIdx(['交易对方']);
  const idxDesc = colIdx(['商品说明', '商品名称', '商品']);
  const idxBizCategory = colIdx(['交易分类', '交易类型', '类型']);
  const idxStatus = colIdx(['当前状态', '交易状态']);
  const idxOrderId = colIdx(['交易单号', '交易订单号', '交易号']);
  const idxNote = colIdx(['备注']);

  const rows: ParsedBillRow[] = [];
  let skippedCount = 0;
  let duplicateCount = 0;

  for (let r = headerIdx + 1; r < matrix.length; r++) {
    const cells = matrix[r];
    if (!cells || cells.every((c) => !String(c ?? '').trim())) continue;

    const rawDirection = idxType >= 0 ? String(cells[idxType] ?? '').trim() : '';
    let txType: TransactionType | null = null;
    if (rawDirection === '支出') txType = 'expense';
    else if (rawDirection === '收入') txType = 'income';
    else {
      // '/' or '不计收支' or '中性交易' (e.g. balance transfers/credit card repayments)
      skippedCount += 1;
      continue;
    }

    const status = idxStatus >= 0 ? String(cells[idxStatus] ?? '').trim() : '';
    if (
      status.includes('交易关闭') ||
      status.includes('已全额退款') ||
      status.includes('已撤销') ||
      status.includes('失败')
    ) {
      skippedCount += 1;
      continue;
    }

    const amountCents = idxAmount >= 0 ? parseAmountToCents(cells[idxAmount]) : 0;
    const dt = idxTime >= 0 ? parseDateTime(String(cells[idxTime] ?? '')) : null;
    if (!amountCents || !dt) {
      skippedCount += 1;
      continue;
    }

    const counterparty = idxCounterparty >= 0 ? String(cells[idxCounterparty] ?? '').trim() : '';
    const itemDesc = idxDesc >= 0 ? String(cells[idxDesc] ?? '').trim() : '';
    const bizCategory = idxBizCategory >= 0 ? String(cells[idxBizCategory] ?? '').trim() : '';
    const rawNote = idxNote >= 0 ? String(cells[idxNote] ?? '').trim() : '';
    const rawOrderId = idxOrderId >= 0 ? String(cells[idxOrderId] ?? '').replace(/[\t'"]/g, '').trim() : '';

    const fallbackKey = `${dt.date}_${dt.time}_${txType}_${amountCents}_${counterparty}_${itemDesc}`;
    const externalId = `${source}:${rawOrderId || fallbackKey}`;
    const isDuplicate = existingExternalIds.has(externalId);
    if (isDuplicate) duplicateCount += 1;

    const guessText = `${bizCategory} ${counterparty} ${itemDesc} ${rawNote}`;
    const categoryId = guessCategoryId(txType, guessText, categories);

    const noteParts = [counterparty, itemDesc !== '/' ? itemDesc : '', rawNote !== '/' ? rawNote : '']
      .map((s) => s.trim())
      .filter(Boolean);
    const note = Array.from(new Set(noteParts)).join(' · ');

    rows.push({
      tempId: `${r}-${externalId}`,
      source,
      externalId,
      date: dt.date,
      time: dt.time,
      type: txType,
      amountCents,
      categoryId,
      counterparty,
      itemDesc,
      note,
      status,
      isDuplicate,
      selected: !isDuplicate,
    });
  }

  return {
    source,
    rows,
    skippedCount,
    duplicateCount,
  };
}

export function parseCsvBillText(
  csvText: string,
  categories: Category[],
  existingExternalIds: Set<string>,
  fileNameHint = '',
): BillParseSummary {
  const parsed = Papa.parse<string[]>(csvText, {
    skipEmptyLines: true,
  });
  return buildRowsFromMatrix(parsed.data, categories, existingExternalIds, fileNameHint);
}

export async function parseBillFile(
  file: File,
  categories: Category[],
  existingExternalIds: Set<string>,
): Promise<BillParseSummary> {
  const buffer = await file.arrayBuffer();
  const lowerName = file.name.toLowerCase();

  if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
    const workbook = XLSX.read(buffer, { type: 'array' });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new Error('Excel 文件中未找到工作表');
    }
    const sheet = workbook.Sheets[firstSheetName];
    const matrix = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, raw: false });
    return buildRowsFromMatrix(matrix, categories, existingExternalIds, file.name);
  }

  const text = decodeBufferSmart(buffer);
  return parseCsvBillText(text, categories, existingExternalIds, file.name);
}
