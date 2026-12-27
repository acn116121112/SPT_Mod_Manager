/**
 * Regressão de metadados SPT 5.0 cobrindo o leitor ECMA-335 (dotnet.ts):
 * - atributos BepInPlugin cuja classe vem compilada dentro do próprio DLL (MethodDef);
 * - construtores com ordem livre, literais deduplicados no heap #US e GUID sem ponto;
 * - ponta a ponta: scanMods encontra plugin com atributo embutido pelo GUID lido do blob.
 */
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { readDllModMetadata, scanMods } from "../electron/modManager";
import { lerAssembly } from "../electron/dotnet";

let ok = 0;
let fail = 0;
function check(label: string, got: unknown, want: unknown) {
  if (JSON.stringify(got) === JSON.stringify(want)) {
    ok++;
    console.log("  ok   " + label);
  } else {
    fail++;
    console.log(`  FAIL ${label}\n         esperado ${JSON.stringify(want)}\n         obtido   ${JSON.stringify(got)}`);
  }
}

const FIX = path.join(__dirname, "fixtures", "spt50");
const dllPath = (nome: string) => path.join(FIX, nome);
function campos5(dll: string) {
  const m = readDllModMetadata(dllPath(dll), "server");
  return { guid: m.guid, name: m.name, author: m.author, version: m.version, sptVersion: m.sptVersion };
}

console.log("\nmetadados de servidor lidos do IL do construtor");
check("template 5.0: ordem normal, autor de 2 letras", campos5("ConstructorBasic.dll"), {
  guid: "com.fixture.constructorbasic", name: "Constructor Basic", author: "Hj", version: "2.0.0", sptVersion: "~5.0.0"
});
check("Fika: ordem livre, GUID sem ponto e campos opcionais", campos5("ConstructorReordered.dll"), {
  guid: "FikaFixture", name: "server", author: "Fika", version: "3.0.0", sptVersion: "~5.0.0"
});
check("PresetTrader: literais deduplicados no #US não somem nem trocam de campo", campos5("ConstructorDedup.dll"), {
  guid: "com.fixture.dedup", name: "PresetTrader", author: "Bela", version: "2.0.0", sptVersion: "~5.0.0"
});

console.log("\nBepInPlugin compilado dentro do próprio assembly (MethodDef)");
const clientBuf = fs.readFileSync(dllPath("ClientBepInPlugin.dll"));
const lido = lerAssembly(clientBuf);
check("lerAssembly encontra exatamente um plugin via MethodDef", lido?.plugins, [{
  guid: "com.fixture.client.printablelengthprefix0001",
  name: "Fixture Client Plugin With Long Name 001",
  version: "3.0.0"
}]);
check("comprimento SerString imprimível (44 = 0x2c) não gruda no GUID", (() => {
  const m = readDllModMetadata(dllPath("ClientBepInPlugin.dll"), "client");
  return { guid: m.guid, name: m.name, version: m.version };
})(), {
  guid: "com.fixture.client.printablelengthprefix0001",
  name: "Fixture Client Plugin With Long Name 001",
  version: "3.0.0"
});
check("o mesmo DLL client não vira mod de servidor", readDllModMetadata(dllPath("ClientBepInPlugin.dll"), "server").guid, undefined);
check("buffer inválido devolve null sem lançar", lerAssembly(Buffer.from("MZnao-e-um-pe")), null);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "spt50-meta-"));
try {
  const raiz = path.join(tmp, "inst");
  const plugDir = path.join(raiz, "BepInEx", "plugins", "EmbPlugin");
  fs.mkdirSync(plugDir, { recursive: true });
  fs.mkdirSync(path.join(raiz, "user", "mods"), { recursive: true });
  fs.copyFileSync(dllPath("ClientBepInPlugin.dll"), path.join(plugDir, "EmbPlugin.dll"));
  const mods = scanMods(raiz, raiz);
  const achado = mods.find((m) => m.dllGuid === "com.fixture.client.printablelengthprefix0001");
  check("scanMods ponta a ponta acha o plugin embutido com versão do blob", achado?.version, "3.0.0");
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(`\n${ok} ok, ${fail} falhas\n`);
process.exit(fail ? 1 : 0);
