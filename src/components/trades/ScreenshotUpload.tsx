"use client";

import { useRef, useState } from "react";
import Image from "next/image";

export interface ScreenshotItem {
  type: "BEFORE" | "AFTER";
  url: string;
}

export function ScreenshotUpload({
  type,
  label,
  value,
  onChange,
}: {
  type: "BEFORE" | "AFTER";
  label: string;
  value: string | null;
  onChange: (url: string | null) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFile(file: File) {
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: formData });

      // Server může za chybových stavů (např. neočekávaná výjimka, timeout
      // proxy apod.) vrátit prázdné tělo nebo čistý text místo JSON - nejdřív
      // přečteme text a až poté se ho pokusíme naparsovat, aby res.json()
      // nikdy nevyhodil nezachycenou SyntaxError.
      const text = await res.text();
      let data: { url?: string; error?: string } = {};
      if (text) {
        try {
          data = JSON.parse(text);
        } catch {
          // Odpověď nebyla JSON (typicky HTML/text chybová stránka) -
          // použijeme obecnou hlášku podle HTTP stavu níže.
        }
      }

      if (!res.ok) throw new Error(data.error ?? `Nahrání se nezdařilo (HTTP ${res.status})`);
      if (!data.url) throw new Error("Server nevrátil platnou odpověď");
      onChange(data.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Nahrání se nezdařilo");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div>
      <label>{label}</label>
      <div className="border border-dashed border-card-border rounded-lg p-3 flex flex-col items-center gap-2 bg-surface-2">
        {value ? (
          <div className="relative w-full h-40">
            <Image src={value} alt={`${type} screenshot - ${label}`} fill className="object-contain rounded-md" unoptimized />
          </div>
        ) : (
          <span className="text-xs text-muted-2 py-6">{uploading ? "Nahrávám..." : "PNG, JPG nebo WEBP"}</span>
        )}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="text-xs px-3 py-1.5 rounded-md bg-surface border border-card-border hover:border-accent"
          >
            {value ? "Nahradit" : "Vybrat soubor"}
          </button>
          {value && (
            <button
              type="button"
              onClick={() => onChange(null)}
              className="text-xs px-3 py-1.5 rounded-md text-red hover:bg-red-soft"
            >
              Odstranit
            </button>
          )}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFile(file);
          }}
        />
        {error && <span className="text-xs text-red">{error}</span>}
      </div>
    </div>
  );
}
