"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { FormEvent } from "react";
import { BookOpen, Check, ExternalLink, FileText, Plus, Trash2 } from "lucide-react";
import { getPdfAttachment, removePdfAttachment, savePdfAttachment } from "@/lib/pdfAttachments";
import { getChecklistItems, setChecklistItems, type ChecklistItem } from "@/lib/storage";

type Filter = "all" | "task" | "read" | "done";

export default function ChecklistPage() {
  const searchParams = useSearchParams();
  const focusedSubjectId = searchParams.get("subject") || "";
  const [items, setItems] = useState<ChecklistItem[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [resourceUrl, setResourceUrl] = useState("");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [attachmentUrls, setAttachmentUrls] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [kind, setKind] = useState<"task" | "read">("task");
  const [filter, setFilter] = useState<Filter>("all");
  const [ready, setReady] = useState(false);
  const [holdingId, setHoldingId] = useState("");
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const objectUrls = useRef<string[]>([]);
  const itemsRef = useRef<ChecklistItem[]>([]);

  useEffect(() => {
    let active = true;
    const saved = getChecklistItems();
    itemsRef.current = saved;
    setItems(saved);
    Promise.all(saved.filter((item) => item.attachmentId).map(async (item) => {
      const blob = await getPdfAttachment(item.attachmentId!);
      return blob ? [item.id, URL.createObjectURL(blob)] as const : null;
    })).then((results) => {
      if (!active) {
        results.forEach((result) => { if (result) URL.revokeObjectURL(result[1]); });
        return;
      }
      const resolved = results.filter((result): result is readonly [string, string] => Boolean(result));
      objectUrls.current.push(...resolved.map((result) => result[1]));
      setAttachmentUrls(Object.fromEntries(resolved));
      setReady(true);
    }).catch(() => setReady(true));
    return () => { active = false; };
  }, []);

  useEffect(() => () => objectUrls.current.forEach((url) => URL.revokeObjectURL(url)), []);

  const filtered = useMemo(() => items.filter((item) => {
    if (focusedSubjectId && item.subjectId !== focusedSubjectId) return false;
    if (filter === "done") return item.completed;
    if (filter === "task" || filter === "read") return item.kind === filter && !item.completed;
    return !item.completed;
  }), [items, filter, focusedSubjectId]);
  const scopedItems = focusedSubjectId ? items.filter((item) => item.subjectId === focusedSubjectId) : items;
  const completed = scopedItems.filter((item) => item.completed).length;
  const save = (next: ChecklistItem[]) => { itemsRef.current = next; setItems(next); setChecklistItems(next); };

  const addItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    let normalizedUrl = resourceUrl.trim();
    if (normalizedUrl && !/^https?:\/\//i.test(normalizedUrl)) normalizedUrl = `https://${normalizedUrl}`;
    if (normalizedUrl) {
      try {
        const parsedUrl = new URL(normalizedUrl);
        if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") throw new Error();
      } catch {
        window.showToast?.("Enter a valid web link or PDF URL", "ERR");
        return;
      }
    }
    if (pdfFile && pdfFile.type !== "application/pdf" && !pdfFile.name.toLowerCase().endsWith(".pdf")) {
      window.showToast?.("Choose a PDF file", "ERR");
      return;
    }
    const id = crypto.randomUUID();
    const attachmentId = pdfFile ? `checklist-${id}` : undefined;
    setSaving(true);
    try {
      if (pdfFile && attachmentId) await savePdfAttachment(attachmentId, pdfFile);
    } catch {
      setSaving(false);
      window.showToast?.("Could not save that PDF in this browser", "ERR");
      return;
    }
    const item: ChecklistItem = { id, title: trimmed, description: description.trim() || undefined, kind, completed: false, subjectId: focusedSubjectId || undefined, resourceUrl: normalizedUrl || undefined, attachmentId, createdAt: Date.now() };
    save([item, ...itemsRef.current]);
    if (pdfFile && attachmentId) {
      const url = URL.createObjectURL(pdfFile);
      objectUrls.current.push(url);
      setAttachmentUrls((current) => ({ ...current, [id]: url }));
    }
    setTitle("");
    setDescription("");
    setResourceUrl("");
    setPdfFile(null);
    setSaving(false);
    window.showToast?.(kind === "read" ? "Reading added" : "Task added", "OK");
  };

  const toggleItem = (id: string) => save(itemsRef.current.map((item) => item.id === id ? { ...item, completed: !item.completed } : item));
  const clearHold = () => { if (holdTimer.current) clearTimeout(holdTimer.current); holdTimer.current = null; setHoldingId(""); };
  const startHold = (id: string) => {
    clearHold();
    setHoldingId(id);
    holdTimer.current = setTimeout(() => {
      const latestItems = itemsRef.current;
      const removed = latestItems.find((item) => item.id === id);
      if (removed?.attachmentId) void removePdfAttachment(removed.attachmentId);
      setAttachmentUrls((current) => { const next = { ...current }; if (next[id]) { URL.revokeObjectURL(next[id]); objectUrls.current = objectUrls.current.filter((url) => url !== next[id]); } delete next[id]; return next; });
      save(latestItems.filter((item) => item.id !== id));
      window.showToast?.("Removed from checklist", "OK");
    }, 1000);
  };
  useEffect(() => () => { if (holdTimer.current) clearTimeout(holdTimer.current); }, []);

  const counts = { all: scopedItems.filter((item) => !item.completed).length, task: scopedItems.filter((item) => item.kind === "task" && !item.completed).length, read: scopedItems.filter((item) => item.kind === "read" && !item.completed).length, done: completed };
  const filters: { key: Filter; label: string }[] = [{ key: "all", label: "Up next" }, { key: "task", label: "To do" }, { key: "read", label: "To read" }, { key: "done", label: "Done" }];

  return <div className="mx-auto max-w-5xl space-y-5">
    <header className="flex flex-col gap-5 border-b border-[var(--lj-border)] pb-6 sm:flex-row sm:items-end sm:justify-between">
      <h1 className="text-4xl font-semibold leading-tight tracking-tight text-[var(--lj-text)] sm:text-5xl">Study list</h1>
      <div className="sm:text-right"><p className="text-xs font-medium text-[var(--lj-text-muted)]">Completed</p><p className="mt-1 text-xl font-semibold tabular-nums text-[var(--lj-text)]">{completed}<span className="text-sm font-normal text-[#8B8C83]"> / {items.length}</span></p></div>
    </header>

    <form onSubmit={addItem} className="grid gap-3 rounded-3xl border border-[var(--lj-border)] bg-[var(--lj-surface)] p-4 shadow-[0_12px_35px_rgba(35,32,22,.04)] sm:p-5">
      <div className="flex items-center gap-2 rounded-full bg-[#F3F1EA] p-1.5 sm:w-fit">{(["task", "read"] as const).map((item) => <button key={item} type="button" aria-pressed={kind === item} onClick={() => setKind(item)} className={`rounded-full px-4 py-2 text-sm font-semibold transition active:scale-95 ${kind === item ? "bg-[#34372F] text-white shadow-sm" : "text-[#66675F] hover:bg-[var(--lj-surface)]"}`}>{item === "task" ? "To do" : "To read"}</button>)}</div>
      <div className="grid gap-3 md:grid-cols-2"><label className="sr-only" htmlFor="checklist-title">Task or reading title</label><input id="checklist-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder={kind === "read" ? "Reading title" : "Task title"} className="min-w-0 rounded-xl border border-[var(--lj-border)] bg-[#FCFBF8] px-4 py-3 text-base font-semibold text-[var(--lj-text)] outline-none placeholder:font-normal placeholder:text-[#96978E] focus:border-[#4B996B]" /><label className="sr-only" htmlFor="checklist-description">Short description</label><input id="checklist-description" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Short description (optional)" maxLength={180} className="min-w-0 rounded-xl border border-[var(--lj-border)] bg-[#FCFBF8] px-4 py-3 text-sm text-[var(--lj-text)] outline-none placeholder:text-[#96978E] focus:border-[#4B996B]" /></div>
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto]"><label className="sr-only" htmlFor="resource-url">Optional link or PDF URL</label><div className="flex min-w-0 items-center gap-2 rounded-xl border border-[var(--lj-border)] bg-[#FCFBF8] px-3 focus-within:border-[#4B996B]"><FileText size={17} className="shrink-0 text-[var(--lj-text-muted)]" /><input id="resource-url" type="text" value={resourceUrl} onChange={(event) => setResourceUrl(event.target.value)} placeholder="Paste a link or PDF URL" className="min-w-0 flex-1 bg-transparent py-3 text-sm text-[var(--lj-text)] outline-none placeholder:text-[#96978E]" /></div><label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--lj-border)] bg-[#FCFBF8] px-4 py-3 text-sm font-semibold text-[#55564F] transition hover:bg-[#F3F1EA]"><FileText size={16} />{pdfFile ? "PDF ready" : "Choose PDF"}<input type="file" accept="application/pdf,.pdf" onChange={(event) => setPdfFile(event.target.files?.[0] || null)} className="sr-only" /></label><button type="submit" disabled={!title.trim() || saving} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#34372F] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#4B996B] active:scale-[.97] disabled:opacity-40"><Plus size={17} />{saving ? "Saving…" : "Add to list"}</button></div>
    </form>

    <section className="overflow-hidden rounded-3xl border border-[var(--lj-border)] bg-[var(--lj-surface)] shadow-[0_12px_35px_rgba(35,32,22,.04)]"><div className="flex flex-col gap-3 border-b border-[var(--lj-border)] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"><h2 className="text-xl font-semibold text-[var(--lj-text)]">Your list</h2><nav aria-label="Filter checklist" className="relative grid w-fit grid-cols-4 gap-1 rounded-full bg-[#F3F1EA] p-1"><span aria-hidden="true" className="absolute bottom-1 left-1 top-1 w-[calc((100%_-_0.5rem)_/_4)] rounded-full bg-[var(--lj-surface)] shadow-sm transition-transform duration-300" style={{ transform: `translateX(${filters.findIndex((item) => item.key === filter) * 100}%)` }} />{filters.map((item) => <button key={item.key} type="button" aria-pressed={filter === item.key} onClick={() => setFilter(item.key)} className={`relative z-10 rounded-full px-3 py-2 text-xs font-semibold transition active:scale-95 ${filter === item.key ? "text-[#30322B]" : "text-[var(--lj-text-secondary)] hover:text-[#30322B]"}`}>{item.label}<span className="ml-1 opacity-60">{counts[item.key]}</span></button>)}</nav></div>
      <div className="space-y-2 p-3 sm:p-5">{!ready ? [0, 1, 2].map((row) => <div key={row} className="h-[72px] animate-pulse rounded-2xl bg-[#F3F1EA]" />) : filtered.length === 0 ? <div className="rounded-2xl bg-[var(--lj-surface)] px-5 py-12 text-center"><BookOpen className="mx-auto text-[#4B996B]" size={27} /><h3 className="mt-3 text-lg font-semibold text-[#30322B]">{filter === "done" ? "No completed items yet" : "Your list is empty"}</h3></div> : filtered.map((item) => { const sourceUrl = item.resourceUrl || attachmentUrls[item.id]; return <article key={item.id} className={`flex items-center gap-3 rounded-2xl border p-4 transition sm:gap-4 sm:p-5 ${item.completed ? "border-[#D9E8DC] bg-[#F2F8F2]" : "border-[var(--lj-border)] bg-[#FCFBF8] hover:border-[#C8DCCB]"}`}><button type="button" aria-label={item.completed ? "Mark incomplete" : "Mark complete"} aria-pressed={item.completed} onClick={() => toggleItem(item.id)} className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition active:scale-90 ${item.completed ? "border-[#4B996B]/30 bg-[#DDEEE2] text-[#2A754B]" : "border-black/15 bg-[var(--lj-surface)] text-transparent hover:border-[#4B996B]"}`}><Check size={18} /></button><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-[#F0EEE7] px-2 py-1 text-[10px] font-semibold text-[#72736A]">{item.kind === "read" ? "Reading" : "Task"}</span></div><h3 className={`mt-1 break-words text-lg font-semibold leading-snug ${item.completed ? "text-[var(--lj-text-secondary)] line-through" : "text-[#30322B]"}`}>{item.title}</h3>{item.description && <p className="mt-1 break-words text-sm leading-5 text-[var(--lj-text-secondary)]">{item.description}</p>}</div>{sourceUrl && <a href={sourceUrl} target="_blank" rel="noopener noreferrer" aria-label={`Open resource for ${item.title} in a new tab`} className="inline-flex shrink-0 items-center gap-2 rounded-full border border-[var(--lj-border)] bg-[var(--lj-surface)] px-3 py-2 text-xs font-semibold text-[#4E4F47] transition hover:border-[#4B996B]/40 hover:bg-[#EEF6EE] hover:text-[#286A45]"><ExternalLink size={15} /><span className="hidden sm:inline">Open</span></a>}<button type="button" title="Press and hold to remove" aria-label={holdingId === item.id ? "Keep holding to remove" : "Hold to remove item"} onPointerDown={() => startHold(item.id)} onPointerUp={clearHold} onPointerLeave={clearHold} onKeyDown={(event) => { if (!event.repeat && (event.key === " " || event.key === "Enter")) startHold(item.id); }} onKeyUp={(event) => { if (event.key === " " || event.key === "Enter") clearHold(); }} className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full text-[#91928A] transition hover:bg-red-50 hover:text-red-600 active:scale-95"><span className="absolute inset-y-0 left-0 bg-red-100 transition-[width] duration-[1100ms] ease-linear" style={{ width: holdingId === item.id ? "100%" : "0%" }} /><Trash2 size={16} className="relative" /></button></article>; })}</div>
    </section>
  </div>;
}
