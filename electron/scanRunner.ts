/**
 * Lado do processo principal para varredura em segundo plano (ver scanWorker.ts).
 *
 * Reaproveita o mesmo padrão de installRunner.ts: um único utilityProcess criado
 * sob demanda, fallback transparente para o principal se não subir nesta máquina,
 * além de coalescência single-flight e cache curto controlado por geração.
 */

import path from "path";
import { utilityProcess, type UtilityProcess } from "electron";
import { detectConflicts, getModSource, scanMods, type ConflictReport } from "./modManager";
import type { ModInfo } from "./types";

type Op = "scan" | "conflicts";

let processo: UtilityProcess | null = null;
let proximoId = 1;
let jaRespondeu = false;
let semProcesso = false;

const pendentes = new Map<
  number,
  {
    op: Op;
    clientRoot: string;
    serverRoot: string;
    sourceKey: string;
    resolve: (r: any) => void;
    reject: (e: Error) => void;
  }
>();

let scanGeneration = 0;
let inFlightScan: { key: string; generation: number; promise: Promise<ModInfo[]> } | null = null;
let lastScanSnapshot: { key: string; generation: number; mods: ModInfo[]; ts: number } | null = null;

export function invalidateScanCache() {
  scanGeneration++;
  lastScanSnapshot = null;
}

function noPrincipal(op: Op, clientRoot: string, serverRoot: string): Promise<any> {
  return Promise.resolve(op === "scan" ? scanMods(clientRoot, serverRoot) : detectConflicts(clientRoot, serverRoot));
}

function garantirProcesso(): UtilityProcess | null {
  if (semProcesso) return null;
  if (processo) return processo;
  try {
    const p = utilityProcess.fork(path.join(__dirname, "scanWorker.js"), [], {
      serviceName: "SPT Mod Manager scanner"
    });
    p.on("message", (msg: { id: number; result?: unknown; error?: string }) => {
      const pendente = pendentes.get(msg.id);
      if (!pendente) return;
      jaRespondeu = true;
      pendentes.delete(msg.id);
      if (msg.error !== undefined) pendente.reject(new Error(msg.error));
      else pendente.resolve(msg.result);
    });
    p.on("exit", (codigo) => {
      if (processo === p) processo = null;
      if (!jaRespondeu) {
        semProcesso = true;
        for (const [id, pendente] of pendentes) {
          pendentes.delete(id);
          noPrincipal(pendente.op, pendente.clientRoot, pendente.serverRoot).then(pendente.resolve, pendente.reject);
        }
        return;
      }
      for (const [id, pendente] of pendentes) {
        pendentes.delete(id);
        pendente.reject(new Error(`the scanner process stopped unexpectedly (code ${codigo})`));
      }
    });
    processo = p;
    return p;
  } catch {
    return null;
  }
}

function rodar(op: Op, clientRoot: string, serverRoot: string, sourceKey: string): Promise<any> {
  const p = garantirProcesso();
  if (!p) return noPrincipal(op, clientRoot, serverRoot);
  const id = proximoId++;
  return new Promise((resolve, reject) => {
    pendentes.set(id, { op, clientRoot, serverRoot, sourceKey, resolve, reject });
    p.postMessage({ id, op, clientRoot, serverRoot, sourceKey });
  });
}

export function scanModsAsync(
  clientRoot: string,
  serverRoot: string,
  options?: { reuseRecentMs?: number }
): Promise<ModInfo[]> {
  const sourceKey = getModSource().key;
  const key = `${clientRoot}|${serverRoot}|${sourceKey}`;
  const gen = scanGeneration;

  const reuseMs = options?.reuseRecentMs ?? 0;
  if (
    reuseMs > 0 &&
    lastScanSnapshot &&
    lastScanSnapshot.key === key &&
    lastScanSnapshot.generation === gen &&
    Date.now() - lastScanSnapshot.ts <= reuseMs
  ) {
    return Promise.resolve(lastScanSnapshot.mods);
  }

  if (inFlightScan && inFlightScan.key === key && inFlightScan.generation === gen) {
    return inFlightScan.promise;
  }

  const promise = (rodar("scan", clientRoot, serverRoot, sourceKey) as Promise<ModInfo[]>).then((mods) => {
    if (scanGeneration === gen) {
      lastScanSnapshot = { key, generation: gen, mods, ts: Date.now() };
    }
    return mods;
  });

  const entry = { key, generation: gen, promise };
  inFlightScan = entry;
  void promise.finally(() => {
    if (inFlightScan === entry) inFlightScan = null;
  });

  return promise;
}

export function detectConflictsAsync(clientRoot: string, serverRoot: string): Promise<ConflictReport> {
  return rodar("conflicts", clientRoot, serverRoot, getModSource().key) as Promise<ConflictReport>;
}

export function shutdownScanWorker() {
  if (!processo) return;
  try {
    processo.kill();
  } catch {
    // já encerrado
  }
  processo = null;
}
