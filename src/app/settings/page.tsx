"use client";

import { useState } from "react";
import { useAccount } from "@/contexts/AccountContext";
import { Card } from "@/components/ui/Card";
import { SESSIONS } from "@/types/trade";
import { displayKey } from "@/lib/format";

export default function SettingsPage() {
  const { account, accountId, accounts, setAccountId, refreshAccounts } = useAccount();
  const [form, setForm] = useState({
    name: "",
    currency: "USD",
    startingBalance: "10000",
    defaultRiskPct: "1",
    defaultInstrument: "NQ",
    defaultSession: "New York",
    commissionPerSide: "0",
    timezone: "Europe/Prague",
    breakevenThreshold: "0",
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [newAccount, setNewAccount] = useState({ name: "", currency: "USD", startingBalance: "10000" });
  const [creating, setCreating] = useState(false);

  // Validuje číselné pole: prázdný string nebo nečíselná hodnota je chyba,
  // aby se zabránilo tichému dopadu Number("") === 0 (např. vymazání pole
  // "Počáteční zůstatek" by jinak nechtěně uložilo zůstatek = 0).
  function parseRequiredNumber(value: string, label: string): number {
    const trimmed = value.trim();
    if (trimmed === "") throw new Error(`${label}: pole nesmí být prázdné`);
    const n = Number(trimmed);
    if (!Number.isFinite(n)) throw new Error(`${label}: musí být platné číslo`);
    return n;
  }

  // Render-phase adjustment (viz https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes):
  // při změně `account` (nový fetch/refresh) synchronně během renderu přepíšeme
  // formulář - bez setState voleného přímo v efektu.
  const [prevAccount, setPrevAccount] = useState(account);
  if (account !== prevAccount) {
    setPrevAccount(account);
    if (account) {
      setForm({
        name: account.name,
        currency: account.currency,
        startingBalance: String(account.startingBalance),
        defaultRiskPct: String(account.defaultRiskPct),
        defaultInstrument: account.defaultInstrument,
        defaultSession: account.defaultSession,
        commissionPerSide: String(account.commissionPerSide),
        timezone: account.timezone,
        breakevenThreshold: String(account.breakevenThreshold),
      });
    }
  }

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function handleSave() {
    if (!accountId) return;
    setSaved(false);
    setFormError(null);

    let payload: Record<string, unknown>;
    try {
      if (!form.name.trim()) throw new Error("Název účtu: pole nesmí být prázdné");
      payload = {
        name: form.name.trim(),
        currency: form.currency,
        startingBalance: parseRequiredNumber(form.startingBalance, "Počáteční zůstatek"),
        defaultRiskPct: parseRequiredNumber(form.defaultRiskPct, "Výchozí risk %"),
        defaultInstrument: form.defaultInstrument.toUpperCase(),
        defaultSession: form.defaultSession,
        commissionPerSide: parseRequiredNumber(form.commissionPerSide, "Komise / strana"),
        timezone: form.timezone,
        breakevenThreshold: parseRequiredNumber(form.breakevenThreshold, "Práh pro BE"),
      };
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Neplatná hodnota ve formuláři");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/accounts/${accountId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error ?? "Uložení se nezdařilo");
      }
      await refreshAccounts();
      setSaved(true);
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Uložení se nezdařilo");
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateAccount() {
    if (!newAccount.name.trim()) return;
    setFormError(null);
    let startingBalance: number;
    try {
      startingBalance = parseRequiredNumber(newAccount.startingBalance, "Počáteční zůstatek");
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Neplatná hodnota ve formuláři");
      return;
    }

    setCreating(true);
    try {
      const res = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newAccount.name.trim(),
          currency: newAccount.currency,
          startingBalance,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error ?? "Vytvoření účtu se nezdařilo");
      }
      const created = await res.json();
      await refreshAccounts();
      setAccountId(created.id);
      setNewAccount({ name: "", currency: "USD", startingBalance: "10000" });
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Vytvoření účtu se nezdařilo");
    } finally {
      setCreating(false);
    }
  }

  async function handleDeleteAccount(id: string) {
    if (!confirm("Opravdu smazat tento účet včetně všech obchodů? Tuto akci nelze vrátit zpět.")) return;
    await fetch(`/api/accounts/${id}`, { method: "DELETE" });
    const remaining = await refreshAccounts();
    if (remaining.length) setAccountId(remaining[0].id);
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl font-bold">Nastavení</h1>
        <p className="text-sm text-muted">Správa účtů a výchozích hodnot</p>
      </div>

      <Card title="Účty">
        <div className="space-y-2">
          {accounts.map((a) => (
            <div
              key={a.id}
              className={`flex items-center justify-between px-3 py-2 rounded-lg border ${
                a.id === accountId ? "border-accent bg-accent-soft" : "border-card-border"
              }`}
            >
              <button onClick={() => setAccountId(a.id)} className="text-sm font-medium text-left flex-1">
                {a.name} <span className="text-muted-2 text-xs">({a.currency})</span>
              </button>
              <span className="text-xs text-muted mr-3">{a._count?.trades ?? 0} obchodů</span>
              {accounts.length > 1 && (
                <button onClick={() => handleDeleteAccount(a.id)} className="text-xs text-red hover:underline">
                  Smazat
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="mt-4 pt-4 border-t border-card-border flex flex-wrap gap-2 items-end">
          <div className="flex-1 min-w-[140px]">
            <label>Název nového účtu</label>
            <input value={newAccount.name} onChange={(e) => setNewAccount((n) => ({ ...n, name: e.target.value }))} placeholder="např. FTMO Challenge" className="w-full" />
          </div>
          <div className="w-28">
            <label>Měna</label>
            <input value={newAccount.currency} onChange={(e) => setNewAccount((n) => ({ ...n, currency: e.target.value.toUpperCase() }))} className="w-full" />
          </div>
          <div className="w-36">
            <label>Počáteční zůstatek</label>
            <input
              type="number"
              value={newAccount.startingBalance}
              onChange={(e) => setNewAccount((n) => ({ ...n, startingBalance: e.target.value }))}
              className="w-full"
            />
          </div>
          <button
            onClick={handleCreateAccount}
            disabled={creating || !newAccount.name.trim()}
            className="bg-accent text-white text-sm font-semibold px-4 py-2 rounded-lg disabled:opacity-50"
          >
            + Vytvořit účet
          </button>
        </div>
      </Card>

      {account && (
        <Card title={`Výchozí nastavení účtu — ${account.name}`}>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label>Název účtu</label>
              <input value={form.name} onChange={(e) => set("name", e.target.value)} />
            </div>
            <div>
              <label>Měna</label>
              <input value={form.currency} onChange={(e) => set("currency", e.target.value.toUpperCase())} />
            </div>
            <div>
              <label>Počáteční zůstatek</label>
              <input type="number" step="any" value={form.startingBalance} onChange={(e) => set("startingBalance", e.target.value)} />
            </div>
            <div>
              <label>Výchozí risk %</label>
              <input type="number" step="any" value={form.defaultRiskPct} onChange={(e) => set("defaultRiskPct", e.target.value)} />
            </div>
            <div>
              <label>Výchozí instrument</label>
              <input value={form.defaultInstrument} onChange={(e) => set("defaultInstrument", e.target.value.toUpperCase())} />
            </div>
            <div>
              <label>Výchozí session</label>
              <select value={form.defaultSession} onChange={(e) => set("defaultSession", e.target.value)}>
                {SESSIONS.map((s) => (
                  <option key={s} value={s}>
                    {displayKey(s)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label>Komise / strana</label>
              <input type="number" step="any" value={form.commissionPerSide} onChange={(e) => set("commissionPerSide", e.target.value)} />
            </div>
            <div>
              <label>Časové pásmo</label>
              <input value={form.timezone} onChange={(e) => set("timezone", e.target.value)} />
            </div>
            <div>
              <label>Práh pro BE (R)</label>
              <input type="number" step="any" value={form.breakevenThreshold} onChange={(e) => set("breakevenThreshold", e.target.value)} />
            </div>
          </div>

          {formError && <p className="text-sm text-red mt-3">{formError}</p>}

          <div className="flex items-center gap-3 mt-4">
            <button onClick={handleSave} disabled={saving} className="bg-accent text-white text-sm font-semibold px-4 py-2 rounded-lg disabled:opacity-50">
              {saving ? "Ukládám..." : "Uložit nastavení"}
            </button>
            {saved && <span className="text-sm text-green">Uloženo ✓</span>}
          </div>
        </Card>
      )}
    </div>
  );
}
