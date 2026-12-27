/**
 * Cobre o cache persistente de metadados de DLL, a validade de core.json/PE em
 * cache e o reuso de scan prévio em profiles (sem revarrer o disco).
 */
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import {
  scanMods,
  detectConflicts,
  detectSptVersion,
  detectSptSemver,
  readDllModMetadata
} from "../electron/modManager";
import { listProfiles, createProfile } from "../electron/profiles";
import type { ModInfo } from "../electron/types";

let ok = 0;
let fail = 0;
function check(label: string, got: unknown, want: unknown) {
  const g = JSON.stringify(got);
  const w = JSON.stringify(want);
  if (g === w) {
    ok++;
    console.log(`  ok   ${label}`);
  } else {
    fail++;
    console.log(`  FAIL ${label}\n         esperado ${w}\n         obtido   ${g}`);
  }
}

const FIXTURES = path.join(__dirname, "fixtures");
const fixture = (nome: string) => fs.readFileSync(path.join(FIXTURES, nome));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "scan-perf-"));

function lerCache(raiz: string) {
  const p = path.join(raiz, "user", "spt-mod-manager", "dll-meta-cache.json");
  return JSON.parse(fs.readFileSync(p, "utf-8")) as { version: number; entries: Record<string, { meta: unknown }> };
}

try {
  console.log("\ncache persistente de DLL e isolamento por lado");
  {
    const raiz = path.join(tmp, "inst-cache");
    const srvMod = path.join(raiz, "user", "mods", "SrvA");
    const srvDisabledDir = path.join(raiz, "user", "mods.disabled");
    const cliDir = path.join(raiz, "BepInEx", "plugins");
    fs.mkdirSync(srvMod, { recursive: true });
    fs.mkdirSync(path.join(srvDisabledDir, "DisMod"), { recursive: true });
    fs.mkdirSync(cliDir, { recursive: true });

    const srvDll = path.join(srvMod, "SrvA.dll");
    const disDll = path.join(srvDisabledDir, "DisMod", "DisMod.dll");
    const cliDll = path.join(cliDir, "Cliente.dll");
    fs.writeFileSync(srvDll, fixture("ServerNumeros.dll"));
    fs.writeFileSync(disDll, fixture("ServerAssembly.dll"));
    fs.writeFileSync(cliDll, fixture("Client41.dll"));

    const t0 = new Date(Math.floor(Date.now() / 1000) * 1000);
    fs.utimesSync(srvDll, t0, t0);
    const m1 = scanMods(raiz, raiz);
    check("scan inicial lê versão e GUID do server real", [m1.find((m) => m.id === "SrvA")?.version, m1.find((m) => m.id === "SrvA")?.dllGuid], ["2.1.12", "com.teste.numeros"]);
    check("scan inicial lê client real", m1.find((m) => m.id === "Cliente.dll")?.dllGuid, "com.teste.quarentaeum");

    const cacheRaw = lerCache(raiz);
    check("arquivo dll-meta-cache.json criado com versão atual", [fs.existsSync(path.join(raiz, "user", "spt-mod-manager", "dll-meta-cache.json")), cacheRaw.version === 4], [true, true]);
    check("cache isola por lado (chave com sufixo ::lado)", Object.keys(cacheRaw.entries).some((k) => k.endsWith("::client") || k.endsWith("::server")), true);

    // Mesmo tamanho e mesmo mtime: não relê o conteúdo zerado, responde pelo cache.
    const st = fs.statSync(srvDll);
    fs.writeFileSync(srvDll, Buffer.alloc(st.size, 0));
    fs.utimesSync(srvDll, t0, t0);
    const m2 = scanMods(raiz, raiz);
    check("mtime+size idênticos atingem o cache sem reparsear", m2.find((m) => m.id === "SrvA")?.version, "2.1.12");

    // DLL diferente (tamanho diferente) invalida a entrada e relê.
    fs.writeFileSync(srvDll, fixture("ServerAssembly.dll"));
    fs.utimesSync(srvDll, new Date(t0.getTime() + 10_000), new Date(t0.getTime() + 10_000));
    const m3 = scanMods(raiz, raiz);
    check("mudança de conteúdo/tamanho invalida cache e relê", [m3.find((m) => m.id === "SrvA")?.version, m3.find((m) => m.id === "SrvA")?.dllGuid], ["3.4.5", "com.teste.doassembly"]);

    check("mesmo DLL client lido como server não vaza BepInPlugin", readDllModMetadata(cliDll, "server").guid, undefined);
    check("o mesmo DLL client lido como client devolve o GUID", readDllModMetadata(cliDll, "client").guid, "com.teste.quarentaeum");

    // Pasta com DLL principal de mesmo nome + DLL auxiliar: o loop pode dar break
    // cedo, mas o cache não pode podar o auxiliar como se tivesse sumido.
    const multiDir = path.join(raiz, "user", "mods", "PackComHelper");
    fs.mkdirSync(multiDir, { recursive: true });
    fs.writeFileSync(path.join(multiDir, "PackComHelper.dll"), fixture("ServerNumeros.dll"));
    fs.writeFileSync(path.join(multiDir, "ZHelper.dll"), fixture("ServerFika.dll"));
    scanMods(raiz, raiz);
    const keysComHelper = Object.keys(lerCache(raiz).entries);
    check("DLL auxiliar da pasta continua no cache após break do principal", keysComHelper.some((k) => k.toLowerCase().includes("zhelper.dll")), true);

    // detectConflicts só visita mods ativos: não pode podar entradas de desabilitados.
    detectConflicts(raiz, raiz);
    const afterConflicts = Object.keys(lerCache(raiz).entries);
    check("detectConflicts preserva cache de mod desabilitado", afterConflicts.some((k) => k.toLowerCase().includes("dismod.dll")), true);

    // Remover o desabilitado e rodar scanMods completo poda a entrada órfã.
    fs.rmSync(path.join(srvDisabledDir, "DisMod"), { recursive: true, force: true });
    scanMods(raiz, raiz);
    const afterPrune = Object.keys(lerCache(raiz).entries);
    check("scanMods poda entrada órfã após remoção real", afterPrune.some((k) => k.toLowerCase().includes("dismod.dll")), false);

    // Cache corrompido não quebra scan nem deixa o arquivo inválido.
    fs.writeFileSync(path.join(raiz, "user", "spt-mod-manager", "dll-meta-cache.json"), "{ quebrado", "utf-8");
    const m4 = scanMods(raiz, raiz);
    check("cache corrompido cai no scan real sem quebrar", m4.find((m) => m.id === "SrvA")?.version, "3.4.5");
    check("cache corrompido é regravado como JSON válido", lerCache(raiz).version, 4);
  }

  console.log("\ndetecção de core.json e profiles sem rescan");
  {
    const jogo = path.join(tmp, "inst-core");
    const runtime = path.join(jogo, "SPT_Runtime");
    const cfgDir = path.join(runtime, "SPT_Data", "configs");
    fs.mkdirSync(cfgDir, { recursive: true });
    const coreFile = path.join(cfgDir, "core.json");
    fs.writeFileSync(coreFile, JSON.stringify({ sptVersion: "4.1.2" }));

    check("acha core.json em SPT_Runtime a partir do serverRoot", detectSptSemver(jogo, runtime), "4.1.2");
    check("detectSptVersion usa serverRoot", detectSptVersion(jogo, runtime), "SPT 4.1.2");

    fs.writeFileSync(coreFile, JSON.stringify({ sptVersion: "4.1.3-beta" }));
    check("atualização do core.json invalida cache em memória por mtime/size", detectSptSemver(jogo, runtime), "4.1.3-beta");

    const custom = path.join(tmp, "inst-fallback");
    fs.mkdirSync(path.join(custom, "CustomSub", "configs"), { recursive: true });
    fs.writeFileSync(path.join(custom, "CustomSub", "configs", "core.json"), JSON.stringify({ akiVersion: "3.11.4" }));
    check("fallback recursivo continua encontrando core.json fora dos caminhos diretos", detectSptSemver(custom), "3.11.4");

    fs.mkdirSync(path.join(jogo, "BepInEx", "plugins"), { recursive: true });
    fs.mkdirSync(path.join(runtime, "user", "mods", "M1"), { recursive: true });
    fs.writeFileSync(path.join(runtime, "user", "mods", "M1", "package.json"), JSON.stringify({ name: "M1", version: "1.0.0" }));
    const fakePre: ModInfo[] = [1, 2, 3].map((n) => ({
      id: `Sentinela${n}`,
      name: `Sentinela${n}`,
      originalName: `Sentinela${n}`,
      type: "server",
      enabled: n < 3,
      loadOrder: n,
      installedManually: true
    }));
    const lp = listProfiles(jogo, runtime, fakePre);
    check("listProfiles usa preScannedMods e não revarre o disco (disco tem 1, sentinela tem 3)", [lp.profiles[0].modCount, lp.profiles[0].enabledCount], [3, 2]);
    const cp = createProfile(jogo, runtime, "Secundario");
    check("createProfile continua funcionando sem preScannedMods", cp.success, true);
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(`\n${ok} ok, ${fail} falhas\n`);
process.exit(fail ? 1 : 0);
