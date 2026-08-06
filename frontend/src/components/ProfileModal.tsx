import { useState, type FormEvent } from "react";
import * as api from "../lib/api.js";
import { ApiError } from "../lib/api.js";

// 个人信息卡编辑弹窗。联系方式类型和后端 enum 对齐（wx/qq/github/email）。
// 后端要求“联系方式类型和内容要么都填要么都不填”，前端也做一层轻提示。

const CONTACT_TYPES = [
  { value: "", label: "不填写" },
  { value: "wx", label: "微信" },
  { value: "qq", label: "QQ" },
  { value: "github", label: "GitHub" },
  { value: "email", label: "邮箱" }
];

export function ProfileModal({
  initialName,
  onClose,
  onSaved
}: {
  initialName: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [education, setEducation] = useState("");
  const [bio, setBio] = useState("");
  const [contactType, setContactType] = useState("");
  const [contactValue, setContactValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await api.updateProfile({
        name: name.trim(),
        // 空字符串统一转成 null，语义清晰。
        education: education.trim() || null,
        bio: bio.trim() || null,
        contactType: contactType || null,
        contactValue: contactValue.trim() || null
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "保存失败");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-lg bg-white p-6 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-semibold">编辑个人信息</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-black/40 hover:text-black/70"
            aria-label="关闭"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Field label="昵称">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={20}
              className="w-full rounded-md border border-black/15 px-3 py-2 text-sm outline-none focus:border-meadow"
            />
          </Field>

          <Field label="学历">
            <input
              value={education}
              onChange={(e) => setEducation(e.target.value)}
              maxLength={50}
              placeholder="例如：本科 / 硕士"
              className="w-full rounded-md border border-black/15 px-3 py-2 text-sm outline-none focus:border-meadow"
            />
          </Field>

          <Field label="一句话简介">
            <input
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={100}
              placeholder="介绍一下自己"
              className="w-full rounded-md border border-black/15 px-3 py-2 text-sm outline-none focus:border-meadow"
            />
          </Field>

          <Field label="联系方式">
            <div className="flex gap-2">
              <select
                value={contactType}
                onChange={(e) => setContactType(e.target.value)}
                className="rounded-md border border-black/15 px-2 py-2 text-sm outline-none focus:border-meadow"
              >
                {CONTACT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
              <input
                value={contactValue}
                onChange={(e) => setContactValue(e.target.value)}
                maxLength={100}
                placeholder="联系方式内容"
                // 没选类型时禁用内容输入，避免“有值无类型”被后端拒。
                disabled={!contactType}
                className="flex-1 rounded-md border border-black/15 px-3 py-2 text-sm outline-none focus:border-meadow disabled:bg-black/5"
              />
            </div>
          </Field>

          {error && <p className="text-sm text-clay">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md bg-meadow py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-50"
          >
            {submitting ? "保存中…" : "保存"}
          </button>
        </form>
      </div>
    </div>
  );
}

// 小的表单字段容器，减少重复。
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1 block text-sm text-black/60">{label}</label>
      {children}
    </div>
  );
}
