# 简账 · 极简跨端记账软件 (PC + iOS PWA)

纯前端本地优先（IndexedDB）+ GitHub 私有仓库跨端同步的极简记账应用（免费、免绑银行卡）。

## 核心特性

- **双端适配与 PWA**：
  - 电脑端：左侧导航 + 双栏看板 + 键盘快捷键（`N` 快速记账、`/` 聚焦搜索、输入弹窗支持物理数字/运算符键盘及 `Enter` 保存）
  - iOS 端：底部导航 + 大号记账键 + 防系统键盘弹跳的内置计算器键盘 + Safari「添加到主屏幕」离线可用
- **本地优先 + GitHub 私有仓库同步**：
  - 所有记账数据保存在浏览器本地 `IndexedDB`（Dexie），离线可秒开、秒记
  - 配置一次 GitHub 私有仓库与 Fine-grained Token 后，自动/手动双向合并同步，并保留每次同步的 Git 历史快照
  - 支持一键生成「手机配置口令（`JZCFG:...`）」，iOS 端粘贴即可完成配置
- **微信 / 支付宝账单导入**：
  - 支持 `.csv`（含支付宝 GB18030/GBK 编码）与 `.xlsx` / `.xls` 官方导出账单
  - 纯浏览器本地解析、关键词智能分类、按官方交易单号自动去重
- **统计与预算**：
  - 月度/年度收支总览、交互式分类环形图、每日/月度趋势柱状图
  - 月度总预算 + 分类预算、进度预警与剩余日均可用额度
  - 一键导出 CSV 流水与 JSON 完整备份/恢复

## 本地启动

双击桌面快捷方式 `简账.lnk`（或执行 `launch.bat`），也可以在终端运行：

```bash
npm.cmd run dev
```

## 常用脚本

- `npm.cmd run dev`：启动本地开发服务器
- `npm.cmd run build`：执行 TypeScript 检查并构建 PWA 生产包
- `npm.cmd test`：运行核心单元测试（计算器、账单解析、同步合并、配置编解码）
- `npm.cmd run lint`：运行代码静态检查

## 配置 GitHub 私有仓库同步（免绑银行卡）

1. 登录 GitHub 新建一个 **Private（私有）** 仓库（如 `my-ledger`），勾选 **Add a README file**。
2. 前往 `Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token`。
3. `Repository access` 选择 **Only select repositories** 并选中刚建的私有仓库；`Permissions → Repository permissions → Contents` 设为 **Read and write**。
4. 复制生成的 Token 与仓库名填入软件「设置」页面并点击「立即同步」；之后点「复制手机配置口令」发送到 iOS 端导入即可。
