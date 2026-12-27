/**
 * Processo de varredura de mods (utilityProcess do Electron).
 *
 * Ler centenas de DLLs e extrair strings/metadados no processo principal trava
 * o loop de mensagens da janela. Aqui roda isolado (como installWorker.ts),
 * e o processo principal só aguarda o resultado sem congelar a interface.
 */

import { detectConflicts, scanMods, setModSource } from "./modManager";

interface Pedido {
  id: number;
  op: "scan" | "conflicts";
  clientRoot: string;
  serverRoot: string;
  sourceKey?: string | null;
}

const porta = (process as unknown as { parentPort?: Electron.ParentPort }).parentPort;

porta?.on("message", (evento: { data: Pedido }) => {
  const { id, op, clientRoot, serverRoot, sourceKey } = evento.data;
  try {
    setModSource(sourceKey ?? null);
    const result = op === "scan" ? scanMods(clientRoot, serverRoot) : detectConflicts(clientRoot, serverRoot);
    porta.postMessage({ id, result });
  } catch (err) {
    porta.postMessage({ id, error: err instanceof Error ? err.message : String(err) });
  }
});
