import type { Category } from '../types/ledger';

const BASE_TIME = 1700000000000;

export const DEFAULT_CATEGORIES: Category[] = [
  // Expense categories
  { id: 'cat-food', name: '餐饮', type: 'expense', icon: '🍜', color: '#F97316', sortOrder: 1, isDefault: true, updatedAt: BASE_TIME, deletedAt: null },
  { id: 'cat-transport', name: '交通', type: 'expense', icon: '🚇', color: '#3B82F6', sortOrder: 2, isDefault: true, updatedAt: BASE_TIME, deletedAt: null },
  { id: 'cat-shopping', name: '购物', type: 'expense', icon: '🛍️', color: '#EC4899', sortOrder: 3, isDefault: true, updatedAt: BASE_TIME, deletedAt: null },
  { id: 'cat-grocery', name: '日用', type: 'expense', icon: '🧻', color: '#14B8A6', sortOrder: 4, isDefault: true, updatedAt: BASE_TIME, deletedAt: null },
  { id: 'cat-housing', name: '居住', type: 'expense', icon: '🏠', color: '#8B5CF6', sortOrder: 5, isDefault: true, updatedAt: BASE_TIME, deletedAt: null },
  { id: 'cat-entertainment', name: '娱乐', type: 'expense', icon: '🎮', color: '#A855F7', sortOrder: 6, isDefault: true, updatedAt: BASE_TIME, deletedAt: null },
  { id: 'cat-medical', name: '医疗', type: 'expense', icon: '💊', color: '#EF4444', sortOrder: 7, isDefault: true, updatedAt: BASE_TIME, deletedAt: null },
  { id: 'cat-communication', name: '通讯', type: 'expense', icon: '📱', color: '#06B6D4', sortOrder: 8, isDefault: true, updatedAt: BASE_TIME, deletedAt: null },
  { id: 'cat-education', name: '学习', type: 'expense', icon: '📚', color: '#6366F1', sortOrder: 9, isDefault: true, updatedAt: BASE_TIME, deletedAt: null },
  { id: 'cat-social', name: '人情', type: 'expense', icon: '🎁', color: '#F43F5E', sortOrder: 10, isDefault: true, updatedAt: BASE_TIME, deletedAt: null },
  { id: 'cat-travel', name: '旅行', type: 'expense', icon: '✈️', color: '#0EA5E9', sortOrder: 11, isDefault: true, updatedAt: BASE_TIME, deletedAt: null },
  { id: 'cat-other-expense', name: '其他', type: 'expense', icon: '📦', color: '#64748B', sortOrder: 12, isDefault: true, updatedAt: BASE_TIME, deletedAt: null },

  // Income categories
  { id: 'cat-salary', name: '工资', type: 'income', icon: '💼', color: '#10B981', sortOrder: 1, isDefault: true, updatedAt: BASE_TIME, deletedAt: null },
  { id: 'cat-bonus', name: '奖金', type: 'income', icon: '🏆', color: '#22C55E', sortOrder: 2, isDefault: true, updatedAt: BASE_TIME, deletedAt: null },
  { id: 'cat-invest', name: '理财', type: 'income', icon: '📈', color: '#14B8A6', sortOrder: 3, isDefault: true, updatedAt: BASE_TIME, deletedAt: null },
  { id: 'cat-parttime', name: '兼职', type: 'income', icon: '💻', color: '#06B6D4', sortOrder: 4, isDefault: true, updatedAt: BASE_TIME, deletedAt: null },
  { id: 'cat-refund', name: '退款/报销', type: 'income', icon: '↩️', color: '#3B82F6', sortOrder: 5, isDefault: true, updatedAt: BASE_TIME, deletedAt: null },
  { id: 'cat-redpacket', name: '红包', type: 'income', icon: '🧧', color: '#EF4444', sortOrder: 6, isDefault: true, updatedAt: BASE_TIME, deletedAt: null },
  { id: 'cat-other-income', name: '其他收入', type: 'income', icon: '✨', color: '#64748B', sortOrder: 7, isDefault: true, updatedAt: BASE_TIME, deletedAt: null },
];

export const CATEGORY_EMOJI_POOL = [
  '🍜', '☕', '🍔', '🛒', '🚇', '🚗', '⛽', '🛍️', '👕', '🧻',
  '🏠', '💡', '🎮', '🎬', '🎵', '💊', '🏥', '📱', '📚', '🎁',
  '✈️', '🐶', '🐱', '💄', '🏋️', '📦', '💼', '🏆', '📈', '💻',
  '🧧', '↩️', '✨', '🏦',
];

export const CATEGORY_COLOR_POOL = [
  '#F97316', '#3B82F6', '#EC4899', '#14B8A6', '#8B5CF6',
  '#A855F7', '#EF4444', '#06B6D4', '#6366F1', '#F43F5E',
  '#0EA5E9', '#10B981', '#22C55E', '#EAB308', '#64748B',
];
