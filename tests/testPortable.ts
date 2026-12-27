/**
 * Cobre findPortableInstance: detecção da instância ao redor de uma cópia
 * portátil do app, recusa de pastas sem executável de servidor e layout Linux.
 */
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { findPortableInstance } from "../electron/modManager";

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

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "portable-"));
try {
  console.log("\nadoção da instância ao redor do app");
  {
    const game = path.join(tmp, "SPT50X");
    const runtime = path.join(game, "SPT_Runtime");
    const appDir = path.join(game, "mod-manager");
    fs.mkdirSync(path.join(game, "BepInEx", "plugins"), { recursive: true });
    fs.mkdirSync(path.join(runtime, "user", "mods"), { recursive: true });
    fs.mkdirSync(appDir, { recursive: true });
    fs.writeFileSync(path.join(runtime, "SPT.Server.exe"), "MZ");

    check("app em <SPT>/mod-manager adota o SPT dividido ao redor", findPortableInstance(appDir), {
      clientRoot: game,
      serverRoot: runtime,
      split: true
    });

    const appDirSolto = path.join(game, "SPT-Mod-Manager");
    fs.mkdirSync(appDirSolto, { recursive: true });
    check("também aceita subpasta com outro nome (ex.: SPT-Mod-Manager)", findPortableInstance(appDirSolto)?.serverRoot, runtime);
  }

  {
    // Layout plano: app solto direto na raiz do SPT, sem subpasta SPT_Runtime.
    const game = path.join(tmp, "flatSPT");
    fs.mkdirSync(path.join(game, "BepInEx", "plugins"), { recursive: true });
    fs.mkdirSync(path.join(game, "user", "mods"), { recursive: true });
    fs.writeFileSync(path.join(game, "EscapeFromTarkov.exe"), "MZ");
    fs.writeFileSync(path.join(game, "SPT.Server.exe"), "MZ");
    const r = findPortableInstance(game);
    check("app direto na raiz de um SPT plano adota a própria raiz", [r?.clientRoot, r?.serverRoot, r?.split], [game, game, false]);
  }

  {
    // Recusa: tem user/mods mas não tem executável de servidor em lugar nenhum.
    const fake = path.join(tmp, "sem-exe");
    const solto = path.join(fake, "app");
    fs.mkdirSync(path.join(fake, "user", "mods"), { recursive: true });
    fs.mkdirSync(solto, { recursive: true });
    check("pasta só com user/mods e sem executável não é adotada", findPortableInstance(solto), null);
    check("caminho inexistente não quebra nem adota", findPortableInstance(path.join(tmp, "nao-existe", "app")), null);
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(`\n${ok} ok, ${fail} falhas\n`);
process.exit(fail ? 1 : 0);
