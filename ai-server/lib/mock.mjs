const COLOR_WORDS = {
  红: "#ffc9c9",
  red: "#ffc9c9",
  蓝: "#a5d8ff",
  blue: "#a5d8ff",
  绿: "#b2f2bb",
  green: "#b2f2bb",
  黄: "#ffec99",
  yellow: "#ffec99",
  紫: "#e5dbff",
  purple: "#e5dbff",
  灰: "#e9ecef",
  gray: "#e9ecef",
};

const STROKE_WORDS = {
  红: "#c92a2a",
  red: "#c92a2a",
  蓝: "#1971c2",
  blue: "#1971c2",
  绿: "#2b8a3e",
  green: "#2b8a3e",
  黄: "#e67700",
  yellow: "#e67700",
  紫: "#6741d9",
  purple: "#6741d9",
};

function findColor(text, table) {
  const lower = text.toLowerCase();
  for (const [word, color] of Object.entries(table)) {
    if (lower.includes(word.toLowerCase())) return color;
  }
  return null;
}

export function mockMermaid(prompt) {
  const p = String(prompt || "").toLowerCase();
  if (/登录|login|auth|oauth/.test(p)) {
    return `flowchart LR\n  A[用户] --> B[登录页]\n  B --> C{凭证校验}\n  C -->|成功| D[控制台]\n  C -->|失败| E[错误提示]\n  D --> F[API 服务]`;
  }
  if (/架构|architecture|microservice|微服务|系统/.test(p)) {
    return `flowchart TD\n  A[客户端] --> B[API 网关]\n  B --> C[用户服务]\n  B --> D[订单服务]\n  C --> E[(PostgreSQL)]\n  D --> E\n  D --> F[(Redis)]`;
  }
  if (/流程|process|审批|workflow|步骤/.test(p)) {
    return `flowchart TD\n  A[开始] --> B[提交申请]\n  B --> C{是否通过}\n  C -->|是| D[执行]\n  C -->|否| E[驳回并通知]\n  D --> F[结束]\n  E --> F`;
  }
  const title = String(prompt || "新流程")
    .replace(/[`>"']/g, "")
    .slice(0, 18);
  return `flowchart LR\n  A[${
    title || "需求"
  }] --> B[拆解]\n  B --> C[设计]\n  C --> D[实现]\n  D --> E[交付]`;
}

export function mockEdit(prompt, elements) {
  const text = String(prompt || "");
  const ids = (elements || [])
    .map((el) => el.id)
    .filter(Boolean)
    .slice(0, 30);
  const changes = {};
  const bg = findColor(text, COLOR_WORDS);
  const stroke = findColor(text, STROKE_WORDS);
  if (bg) changes.backgroundColor = bg;
  if (stroke) changes.strokeColor = stroke;
  if (/变大|放大|bigger|larger/.test(text)) {
    changes.width = 1.2;
    changes.height = 1.2;
    changes.__scale = true;
  }
  if (/变小|缩小|smaller/.test(text)) {
    changes.width = 0.8;
    changes.height = 0.8;
    changes.__scale = true;
  }
  if (/左移|向左/.test(text)) changes.x = -40;
  if (/右移|向右/.test(text)) changes.x = 40;
  if (/上移|向上/.test(text)) changes.y = -40;
  if (/下移|向下/.test(text)) changes.y = 40;
  if (/圆角|rounded/.test(text)) changes.roundness = { type: 3 };
  if (/手绘|粗糙/.test(text)) changes.roughness = 2;
  if (/整齐|规整|平直/.test(text)) changes.roughness = 0;

  const operations = ids.map((id) => ({
    type: "update",
    id,
    changes: { ...changes },
  }));
  return {
    reply: operations.length
      ? `已按“${text.slice(0, 30)}”调整 ${
          operations.length
        } 个图形（离线演示模式）。`
      : "当前没有选中可修改的图形。",
    operations,
  };
}

function escapeXml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function mockBeautify(prompt) {
  const title = escapeXml(String(prompt || "产品工作台").slice(0, 24));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#eef2ff"/><stop offset="1" stop-color="#f8fafc"/>
    </linearGradient>
    <linearGradient id="hero" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#4f46e5"/><stop offset="1" stop-color="#06b6d4"/>
    </linearGradient>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="12" stdDeviation="18" flood-color="#0f172a" flood-opacity="0.14"/>
    </filter>
  </defs>
  <rect width="1200" height="800" fill="url(#bg)"/>
  <rect x="48" y="48" width="1104" height="704" rx="28" fill="#ffffff" filter="url(#shadow)"/>
  <rect x="48" y="48" width="260" height="704" rx="28" fill="#111827"/>
  <circle cx="96" cy="100" r="14" fill="#818cf8"/>
  <text x="124" y="106" fill="#f8fafc" font-family="Inter,Arial,sans-serif" font-size="22" font-weight="700">Nova</text>
  ${[0, 1, 2, 3]
    .map(
      (i) =>
        `<rect x="76" y="${
          168 + i * 64
        }" width="204" height="42" rx="10" fill="${
          i === 0 ? "#312e81" : "#1f2937"
        }"/><circle cx="100" cy="${189 + i * 64}" r="6" fill="${
          i === 0 ? "#a5b4fc" : "#4b5563"
        }"/><rect x="118" y="${183 + i * 64}" width="${
          110 - i * 12
        }" height="10" rx="5" fill="${i === 0 ? "#c7d2fe" : "#6b7280"}"/>`,
    )
    .join("")}
  <text x="356" y="128" fill="#0f172a" font-family="Inter,Arial,sans-serif" font-size="34" font-weight="700">${title}</text>
  <rect x="356" y="160" width="220" height="14" rx="7" fill="#cbd5e1"/>
  <rect x="356" y="208" width="744" height="190" rx="20" fill="url(#hero)"/>
  <text x="392" y="278" fill="#ffffff" font-family="Inter,Arial,sans-serif" font-size="30" font-weight="700">从草图到成品</text>
  <text x="392" y="322" fill="#e0e7ff" font-family="Inter,Arial,sans-serif" font-size="18">保留信息结构，重建视觉层级与组件规范。</text>
  <rect x="392" y="346" width="150" height="38" rx="19" fill="#ffffff"/>
  <text x="426" y="371" fill="#4338ca" font-family="Inter,Arial,sans-serif" font-size="16" font-weight="700">开始使用</text>
  ${[0, 1, 2]
    .map(
      (i) =>
        `<rect x="${
          356 + i * 252
        }" y="436" width="228" height="250" rx="18" fill="#f8fafc" stroke="#e2e8f0"/><rect x="${
          380 + i * 252
        }" y="464" width="44" height="44" rx="12" fill="${
          ["#6366f1", "#06b6d4", "#f59e0b"][i]
        }"/><rect x="${
          380 + i * 252
        }" y="530" width="150" height="16" rx="8" fill="#334155"/><rect x="${
          380 + i * 252
        }" y="562" width="182" height="10" rx="5" fill="#cbd5e1"/><rect x="${
          380 + i * 252
        }" y="584" width="150" height="10" rx="5" fill="#cbd5e1"/><rect x="${
          380 + i * 252
        }" y="628" width="92" height="32" rx="16" fill="#eef2ff"/>`,
    )
    .join("")}
</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

export function mockCode(prompt) {
  const title = escapeXml(String(prompt || "Wireframe").slice(0, 40));
  return `<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{margin:0;font-family:Inter,system-ui,sans-serif;background:#f8fafc;color:#0f172a}.wrap{max-width:900px;margin:80px auto;padding:0 24px}.card{background:#fff;border-radius:20px;padding:40px;box-shadow:0 20px 60px rgba(15,23,42,.08)}h1{margin:0 0 12px;font-size:36px}button{border:0;border-radius:999px;background:#4f46e5;color:#fff;padding:12px 22px;font-weight:700}</style></head><body><div class="wrap"><div class="card"><h1>${title}</h1><p>由 Excalidraw 线框生成的生产级页面初稿。</p><button>开始使用</button></div></div></body></html>`;
}
