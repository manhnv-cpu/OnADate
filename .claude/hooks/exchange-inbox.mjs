#!/usr/bin/env node
// SessionStart hook: báo "có thư mới" trong hộp thư beto-exchange khi mở phiên Claude.
// Dùng chung cho hai đội (cùng một file ở beto-studio và OnADate):
//   node exchange-inbox.mjs studio   → việc đội video cần làm (NEED_INFO, DELIVERED, DECLINED, DUPLICATE, DRAFT chờ owner)
//   node exchange-inbox.mjs beto     → việc đội BETO cần làm (NEW, REOPENED)
// Chỉ đọc, không ghi gì. Không tìm thấy hộp thư thì im lặng (exit 0).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const mode = process.argv[2] === 'beto' ? 'beto' : 'studio';
const projectDir = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const exchange = process.env.BETO_EXCHANGE_DIR ?? path.join(path.dirname(projectDir), 'beto-exchange');

const ACTION = {
  studio: {
    NEED_INFO: 'đội BETO cần thêm thông tin → PM trả lời ở mục "Trao đổi"',
    DELIVERED: 'đã giao → edith cập nhật công thức, editor dựng thử golden recipe, rồi VERIFIED/REOPENED',
    DECLINED: 'bị từ chối → edith ghi phương án thay thế vào công thức',
    DUPLICATE: 'trùng → gộp bằng chứng sang mục được trỏ tới',
    DRAFT: 'bản nháp chờ owner duyệt trước khi gửi (NEW)',
  },
  beto: {
    NEW: 'yêu cầu mới → chạy .claude/workflows/video-team-intake.md',
    REOPENED: 'đội video báo tính năng đã giao chưa đạt → xem bằng chứng',
  },
}[mode];

const emit = (userMsg, context) => {
  process.stdout.write(
    JSON.stringify({
      systemMessage: userMsg,
      hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: context },
    }),
  );
  process.exit(0);
};

if (!existsSync(exchange)) {
  if (mode === 'studio') emit(`⚠️ Không thấy hộp thư beto-exchange ở ${exchange}. Chạy scripts/bootstrap.sh.`, `Hộp thư beto-exchange không tồn tại ở ${exchange}; nhắc owner chạy scripts/bootstrap.sh.`);
  process.exit(0);
}

const items = [];
for (const dir of ['feature-requests', 'bug-reports']) {
  const full = path.join(exchange, dir);
  if (!existsSync(full)) continue;
  for (const f of readdirSync(full)) {
    if (!f.endsWith('.md') || f.startsWith('_')) continue;
    const text = readFileSync(path.join(full, f), 'utf8');
    const fm = /^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '';
    const field = (k) => new RegExp(`^${k}:\\s*(.+)$`, 'm').exec(fm)?.[1].replace(/\s+#.*$/, '').trim() ?? '';
    const status = field('status').split(/[\s(]/)[0].toUpperCase();
    if (ACTION[status]) items.push({ id: field('id') || f, title: field('title'), status, file: `${dir}/${f}`, score: Number(field('priority_score')) || 0 });
  }
}

const missingLocal = mode === 'studio' && !existsSync(path.join(projectDir, '.claude', 'settings.local.json'));
if (!items.length && !missingLocal) process.exit(0);

items.sort((a, b) => b.score - a.score);
const lines = items.map((i) => `• ${i.id} [${i.status}] ${i.title} (${i.file}): ${ACTION[i.status]}`);
if (missingLocal) lines.push('• Chưa có .claude/settings.local.json: owner cần chạy scripts/bootstrap.sh');
const who = mode === 'beto' ? 'đội video gửi tới' : 'từ đội BETO / chờ xử lý';
const head = `📬 beto-exchange: ${items.length} mục ${who}`;
emit(
  `${head}\n${lines.join('\n')}`,
  `${head} (${exchange}). Báo owner ngắn gọn ở câu trả lời đầu tiên và hỏi có xử lý ngay không; không tự xử lý khi owner chưa đồng ý.\n${lines.join('\n')}`,
);
